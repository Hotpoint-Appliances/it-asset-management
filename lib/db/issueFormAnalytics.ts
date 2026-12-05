import { query } from "./query";
import { toIsoString } from "./dates";
import { EFFECTIVE_STATUS } from "./issueForms";
import { REMINDER_DAYS, formatIssueFormNumber } from "@/lib/issueForms/rules";
import type {
  CountByName,
  DisputedIssueFormItem,
  MonthlyIssueForms,
  PendingIssueFormItem,
  TimeToSign,
} from "@/types/dashboard";

/** Queries behind the Issue forms dashboard tab (/dashboard/issue-forms). Forms are staff-only,
 * like the register, so nothing here is department-scoped: the page itself requires admin or
 * asset_manager. Status counts come from countIssueFormsByStatus, shared with the register, so
 * the two never disagree. */

/** Forms raised (by created_at) and signed (by acknowledged_at) in each of the last `months`
 * calendar months, this month included, oldest first, zeros for quiet months. */
export async function listMonthlyIssueForms(
  months = 12,
): Promise<MonthlyIssueForms[]> {
  const result = await query<{ month: string; issued: string; signed: string }>(
    `WITH months AS (
       SELECT generate_series(
         date_trunc('month', CURRENT_DATE) - make_interval(months => $1::int - 1),
         date_trunc('month', CURRENT_DATE),
         interval '1 month'
       )::date AS month
     )
     SELECT to_char(m.month, 'YYYY-MM') AS month,
       (SELECT count(*) FROM equipment_issue_forms f
        WHERE date_trunc('month', f.created_at)::date = m.month) AS issued,
       (SELECT count(*) FROM equipment_issue_forms f
        WHERE date_trunc('month', f.acknowledged_at)::date = m.month) AS signed
     FROM months m ORDER BY m.month`,
    [months],
  );
  return result.rows.map((r) => ({
    month: r.month,
    issued: Number(r.issued),
    signed: Number(r.signed),
  }));
}

/** Days from raising to signing, over forms signed in the last 12 months. Counted from when the
 * form was raised, not its latest send, so a re-send doesn't hide a slow signature. */
export async function getTimeToSign(): Promise<TimeToSign> {
  const firstReminderDays = REMINDER_DAYS[0];
  const result = await query<{
    signed_count: string;
    median_days: string | null;
    average_days: string | null;
    before_reminder: string;
  }>(
    `WITH signed AS (
       SELECT extract(epoch FROM f.acknowledged_at - f.created_at) / 86400 AS days
       FROM equipment_issue_forms f
       WHERE f.acknowledged_at IS NOT NULL
         AND f.acknowledged_at >= now() - interval '12 months'
     )
     SELECT count(*) AS signed_count,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY days) AS median_days,
            avg(days) AS average_days,
            count(*) FILTER (WHERE days < $1::int) AS before_reminder
     FROM signed`,
    [firstReminderDays],
  );
  const r = result.rows[0];
  const days = (v: string | null) =>
    v === null ? null : Math.round(Number(v) * 10) / 10;
  return {
    signedCount: Number(r.signed_count),
    medianDays: days(r.median_days),
    averageDays: days(r.average_days),
    beforeReminderCount: Number(r.before_reminder),
    firstReminderDays,
  };
}

/** Pending forms whose link still works, longest waiting first. */
export async function listPendingIssueForms(
  limit = 6,
): Promise<{ items: PendingIssueFormItem[]; total: number }> {
  const result = await query<{
    id: string;
    asset_id: string;
    form_number: string;
    finance_asset_no: string;
    issued_to_name: string;
    created_at: Date | string;
    expires_at: Date | string;
    reminder_count: number;
    email_status: string;
    total: string;
  }>(
    `SELECT f.id, f.asset_id, f.form_number, f.finance_asset_no, f.issued_to_name,
            f.created_at, f.expires_at, f.reminder_count, f.email_status,
            count(*) OVER () AS total
     FROM equipment_issue_forms f
     WHERE ${EFFECTIVE_STATUS} = 'pending'
     ORDER BY f.created_at, f.form_number LIMIT $1`,
    [limit],
  );
  return {
    total: Number(result.rows[0]?.total ?? 0),
    items: result.rows.map((r) => ({
      id: r.id,
      assetId: r.asset_id,
      formNumber: formatIssueFormNumber(r.form_number),
      assetTag: r.finance_asset_no,
      issuedToName: r.issued_to_name,
      createdAt: toIsoString(r.created_at)!,
      expiresAt: toIsoString(r.expires_at)!,
      reminderCount: r.reminder_count,
      emailFailed: r.email_status === "failed",
    })),
  };
}

/** Disputed forms not yet replaced by a new one, newest dispute first. */
export async function listDisputedIssueForms(
  limit = 5,
): Promise<DisputedIssueFormItem[]> {
  const result = await query<{
    id: string;
    asset_id: string;
    form_number: string;
    finance_asset_no: string;
    issued_to_name: string;
    dispute_reason: string | null;
    disputed_at: Date | string;
  }>(
    `SELECT f.id, f.asset_id, f.form_number, f.finance_asset_no, f.issued_to_name,
            f.dispute_reason, f.disputed_at
     FROM equipment_issue_forms f
     WHERE f.status = 'disputed'
     ORDER BY f.disputed_at DESC NULLS LAST, f.form_number DESC LIMIT $1`,
    [limit],
  );
  return result.rows.map((r) => ({
    id: r.id,
    assetId: r.asset_id,
    formNumber: formatIssueFormNumber(r.form_number),
    assetTag: r.finance_asset_no,
    issuedToName: r.issued_to_name,
    disputeReason: r.dispute_reason,
    disputedAt: toIsoString(r.disputed_at)!,
  }));
}

/** Forms per department (as frozen on each form, so a renamed department keeps its history),
 * all time, voided and superseded forms left out: they were never the issue that stood. Every
 * current department is listed, with 0 when it has no forms, plus any old name forms still carry. */
export async function countIssueFormsByDepartment(): Promise<CountByName[]> {
  const result = await query<{ name: string; count: string }>(
    `SELECT COALESCE(c.name, d.name) AS name, COALESCE(c.n, 0) AS count
     FROM (
       SELECT f.department AS name, count(*) AS n
       FROM equipment_issue_forms f
       WHERE f.status NOT IN ('voided', 'superseded')
       GROUP BY f.department
     ) c
     FULL JOIN departments d ON d.name = c.name
     ORDER BY 2 DESC, 1`,
  );
  return result.rows.map((r, i) => ({
    id: i,
    name: r.name,
    count: Number(r.count),
  }));
}

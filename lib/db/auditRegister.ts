import { query } from "./query";
import { toIsoString } from "./dates";
import { resolvedAuditValue } from "./auditLookups";
import { NO_ACTOR_ACTIONS, type AuditRecordType } from "@/lib/audit/events";
import type { AuditLogFilters } from "@/lib/audit/register";
import type {
  AuditEvent,
  AuditFilterOptions,
  AuditSummary,
} from "@/types/auditRegister";

/** The admin audit log page (/audit-log) and its export: asset_audit_log, accessory_audit_log and
 * system_audit_log as one newest-first list. Admin-only, so nothing is department-scoped, and
 * events on deleted assets and accessories stay listed. Filters apply to the union as a whole;
 * Postgres pushes the simple ones down into each branch, where the date and actor indexes from
 * migration 018 serve them. */

/** Who acted: NULL for rows the recipient or the system acted on, whose performed_by is only
 * whoever sent the form, so the actor filter and the people count never credit them with it. */
const actor = (alias: string) =>
  `CASE WHEN ${alias}.action_type = ANY($1::text[]) THEN NULL ELSE ${alias}.performed_by END`;

const EVENTS = `
  SELECT 'asset'::text AS record_type, 'a' || l.id AS key, l.action_type,
         NULL::text AS entity_type, a.id::text AS entity_id, a.asset_tag::text AS entity_ref,
         a.name::text AS entity_label, (a.deleted_at IS NOT NULL) AS entity_deleted,
         NULL::text AS related_asset_id, NULL::text AS related_asset_tag,
         l.field_name, ${resolvedAuditValue("old_value")} AS old_value,
         ${resolvedAuditValue("new_value")} AS new_value, l.note, NULL::text AS ip_address,
         ${actor("l")} AS actor_id, l.performed_at
  FROM asset_audit_log l JOIN assets a ON a.id = l.asset_id
  UNION ALL
  SELECT 'accessory', 'c' || l.id, l.action_type, NULL, acc.id::text, acc.tag::text,
         t.name::text, (acc.deleted_at IS NOT NULL), l.asset_id::text, ra.asset_tag::text,
         l.field_name, l.old_value, l.new_value, l.note, NULL, l.performed_by, l.performed_at
  FROM accessory_audit_log l
  JOIN accessories acc ON acc.id = l.accessory_id
  JOIN accessory_types t ON t.id = acc.type_id
  LEFT JOIN assets ra ON ra.id = l.asset_id
  UNION ALL
  SELECT CASE l.entity_type WHEN 'auth' THEN 'sign_in' WHEN 'user' THEN 'user' ELSE 'settings' END,
         's' || l.id, l.action_type, l.entity_type, l.entity_id,
         CASE WHEN l.entity_type = 'auth' THEN l.entity_label END, l.entity_label, false,
         NULL, NULL, l.field_name, ${resolvedAuditValue("old_value")},
         ${resolvedAuditValue("new_value")}, l.note, l.ip_address, l.performed_by, l.performed_at
  FROM system_audit_log l`;

/** WHERE over `e` (the union) and `u` (the actor), with its parameters from $2 on ($1 is the
 * no-actor action list). `actions: false` leaves the action filter out, for the summary strip. */
function whereClause(
  filters: AuditLogFilters,
  { actions = true }: { actions?: boolean } = {},
): { sql: string; params: unknown[] } {
  const conditions: string[] = [];
  const params: unknown[] = [NO_ACTOR_ACTIONS];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  if (filters.recordTypes.length) {
    conditions.push(`e.record_type = ANY(${add(filters.recordTypes)}::text[])`);
  }
  if (actions && filters.actions.length) {
    conditions.push(
      `(e.record_type || ':' || e.action_type) = ANY(${add(filters.actions)}::text[])`,
    );
  }
  if (filters.performedBy.length) {
    conditions.push(`e.actor_id = ANY(${add(filters.performedBy)}::uuid[])`);
  }
  if (filters.from) {
    conditions.push(`e.performed_at >= ${add(filters.from)}::date`);
  }
  if (filters.to) {
    conditions.push(`e.performed_at < (${add(filters.to)}::date + 1)`);
  }
  if (filters.search) {
    const p = add(filters.search);
    conditions.push(
      `(${[
        "e.entity_ref",
        "e.entity_label",
        "e.related_asset_tag",
        "e.note",
        "e.old_value",
        "e.new_value",
        "e.field_name",
        "e.ip_address",
        "u.full_name",
      ]
        .map((col) => `${col} ILIKE '%' || ${p} || '%'`)
        .join(" OR ")})`,
    );
  }
  return {
    sql: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "",
    params,
  };
}

const FROM = `FROM (${EVENTS}) e LEFT JOIN users u ON u.id = e.actor_id`;

interface EventRow {
  record_type: AuditRecordType;
  key: string;
  action_type: string;
  entity_type: string | null;
  entity_id: string | null;
  entity_ref: string | null;
  entity_label: string | null;
  entity_deleted: boolean;
  related_asset_id: string | null;
  related_asset_tag: string | null;
  field_name: string | null;
  old_value: string | null;
  new_value: string | null;
  note: string | null;
  ip_address: string | null;
  actor_id: string | null;
  actor_name: string | null;
  performed_at: Date | string;
}

function mapEvent(row: EventRow): AuditEvent {
  return {
    key: row.key,
    recordType: row.record_type,
    actionType: row.action_type,
    entityType: row.entity_type,
    entityId: row.entity_id,
    entityRef: row.entity_ref,
    entityLabel: row.entity_label,
    entityDeleted: row.entity_deleted,
    relatedAssetId: row.related_asset_id,
    relatedAssetTag: row.related_asset_tag,
    fieldName: row.field_name,
    oldValue: row.old_value,
    newValue: row.new_value,
    note: row.note,
    ipAddress: row.ip_address,
    performedById: row.actor_id,
    performedByName: row.actor_name,
    performedAt: toIsoString(row.performed_at)!,
  };
}

/** One page, newest first; `limit` null returns every match (the export). */
export async function listAuditEvents(
  filters: AuditLogFilters,
  limit: number | null,
  offset = 0,
): Promise<AuditEvent[]> {
  const { sql, params } = whereClause(filters);
  const paging =
    limit == null
      ? ""
      : `LIMIT ${Math.trunc(limit)} OFFSET ${Math.max(0, Math.trunc(offset))}`;
  const result = await query<EventRow>(
    `SELECT e.*, u.full_name AS actor_name ${FROM} ${sql}
     ORDER BY e.performed_at DESC, e.key DESC ${paging}`,
    params,
  );
  return result.rows.map(mapEvent);
}

export async function countAuditEvents(
  filters: AuditLogFilters,
): Promise<number> {
  const { sql, params } = whereClause(filters);
  const result = await query<{ n: string }>(
    `SELECT count(*) AS n ${FROM} ${sql}`,
    params,
  );
  return Number(result.rows[0].n);
}

/** The summary strip: counted under every filter but the action filter, so each quick-filter
 * chip shows what picking it would give, as the issue-form status chips do. */
export async function summarizeAuditEvents(
  filters: AuditLogFilters,
): Promise<AuditSummary> {
  const { sql, params } = whereClause(filters, { actions: false });
  const result = await query<{
    total: string;
    people: string;
    failed: string;
    deletions: string;
  }>(
    `SELECT count(*) AS total, count(DISTINCT e.actor_id) AS people,
            count(*) FILTER (WHERE e.record_type = 'sign_in'
                               AND e.action_type = 'sign_in_failed') AS failed,
            count(*) FILTER (WHERE e.record_type <> 'sign_in'
                               AND e.action_type = 'deleted') AS deletions
     ${FROM} ${sql}`,
    params,
  );
  const r = result.rows[0];
  return {
    total: Number(r.total),
    people: Number(r.people),
    failedSignIns: Number(r.failed),
    deletions: Number(r.deletions),
  };
}

/** The event-type and performed-by pickers: only values that occur in the log. */
export async function listAuditFilterOptions(): Promise<AuditFilterOptions> {
  const [actions, people] = await Promise.all([
    query<{ record_type: AuditRecordType; action_type: string }>(
      `SELECT DISTINCT 'asset' AS record_type, action_type FROM asset_audit_log
       UNION SELECT DISTINCT 'accessory', action_type FROM accessory_audit_log
       UNION SELECT DISTINCT CASE entity_type WHEN 'auth' THEN 'sign_in'
                               WHEN 'user' THEN 'user' ELSE 'settings' END, action_type
             FROM system_audit_log`,
    ),
    query<{ id: string; name: string }>(
      `SELECT u.id, u.full_name AS name FROM users u
       WHERE EXISTS (SELECT 1 FROM asset_audit_log l WHERE l.performed_by = u.id
                       AND NOT l.action_type = ANY($1::text[]))
          OR EXISTS (SELECT 1 FROM accessory_audit_log l WHERE l.performed_by = u.id)
          OR EXISTS (SELECT 1 FROM system_audit_log l WHERE l.performed_by = u.id)
       ORDER BY u.full_name`,
      [NO_ACTOR_ACTIONS],
    ),
  ]);
  return {
    actions: actions.rows.map((r) => ({
      recordType: r.record_type,
      actionType: r.action_type,
    })),
    people: people.rows,
  };
}

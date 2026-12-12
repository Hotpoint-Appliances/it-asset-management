import { query } from "./query";
import { toIsoString, toDateOnlyString } from "./dates";
import type { AssetRequester } from "./assets";
import type {
  CountByName,
  FleetOverview,
  WarrantyExpiringItem,
  RecentActivityItem,
  AssetInRepairItem,
  LifecycleOverview,
  MonthlyMovement,
  SpecificationBreakdown,
  CategoryBreakdown,
  CategoryDimension,
} from "@/types/dashboard";
import { SPEC_KINDS, type SpecKind } from "@/lib/specifications";

/** Every query here takes the requester and enforces viewer department scoping in SQL, the
 * same query-layer pattern as buildAssetFilterClause in lib/db/assets.ts (itam-conventions:
 * "never filter only in the UI"). `$1` = is-viewer, `$2` = the requester's department id, and
 * the shared fragment below is the only place that pair is interpreted. A viewer with no
 * department matches nothing (`= NULL` is never true), same as the asset list. */
const scopeParams = (requester: AssetRequester) => [
  requester.roleName === "viewer",
  requester.departmentId,
];
const SCOPE = `($1::boolean IS FALSE OR a.department_id = $2)`;

interface CountRow {
  id: number;
  name: string;
  count: string;
}
/** `alias`'s name, prefixed with its parent's (joined as `p`) when it has one. */
const withParent = (alias: string) =>
  `CASE WHEN p.id IS NULL THEN ${alias}.name ELSE p.name || ' › ' || ${alias}.name END`;

const toCounts = (rows: CountRow[]): CountByName[] =>
  rows.map((r) => ({ id: r.id, name: r.name, count: Number(r.count) }));

export async function getFleetOverview(
  requester: AssetRequester,
): Promise<FleetOverview> {
  const params = scopeParams(requester);
  const [status, category, department, location] = await Promise.all([
    // Left-joined from the lookup so a status with zero assets still shows (as 0).
    query<CountRow>(
      `SELECT st.id, st.name, count(a.id) AS count
       FROM asset_statuses st
       LEFT JOIN assets a ON a.status_id = st.id AND a.deleted_at IS NULL AND ${SCOPE}
       GROUP BY st.id ORDER BY st.sort_order`,
      params,
    ),
    // Category, department and location list every entry, those with no live assets as 0, so the
    // cards never silently drop one (they scroll instead). Same LEFT JOIN as status above; the
    // inner join keeps disposed assets out of the match without dropping the lookup row.
    // Category and location names aren't unique (two sites can each have a "Server Room"), so a
    // child is labelled with its parent: "Sarit › Server Room".
    query<CountRow>(
      `SELECT c.id, ${withParent("c")} AS name, count(a.id) AS count
       FROM categories c LEFT JOIN categories p ON p.id = c.parent_category_id
       LEFT JOIN (assets a JOIN asset_statuses st ON st.id = a.status_id AND st.name <> 'disposed')
         ON a.category_id = c.id AND a.deleted_at IS NULL AND ${SCOPE}
       GROUP BY c.id, p.id ORDER BY count(a.id) DESC, 2`,
      params,
    ),
    // A viewer sees only their own department's row; the other departments would all read 0.
    query<CountRow>(
      `SELECT d.id, d.name, count(a.id) AS count
       FROM departments d
       LEFT JOIN (assets a JOIN asset_statuses st ON st.id = a.status_id AND st.name <> 'disposed')
         ON a.department_id = d.id AND a.deleted_at IS NULL AND ${SCOPE}
       WHERE ($1::boolean IS FALSE OR d.id = $2)
       GROUP BY d.id ORDER BY count(a.id) DESC, d.name`,
      params,
    ),
    // The asset's own location, not rolled up to its parent site, same as category.
    query<CountRow>(
      `SELECT l.id, ${withParent("l")} AS name, count(a.id) AS count
       FROM locations l LEFT JOIN locations p ON p.id = l.parent_location_id
       LEFT JOIN (assets a JOIN asset_statuses st ON st.id = a.status_id AND st.name <> 'disposed')
         ON a.location_id = l.id AND a.deleted_at IS NULL AND ${SCOPE}
       GROUP BY l.id, p.id ORDER BY count(a.id) DESC, 2`,
      params,
    ),
  ]);
  const byStatus = toCounts(status.rows);
  const total = byStatus.reduce((sum, s) => sum + s.count, 0);
  const disposed = byStatus.find((s) => s.name === "disposed")?.count ?? 0;
  return {
    total,
    disposed,
    byStatus,
    byCategory: toCounts(category.rows),
    byDepartment: toCounts(department.rows),
    byLocation: toCounts(location.rows),
  };
}

/** Assets whose warranty ends within the next `withinDays` days (today inclusive), soonest first.
 * Disposed assets are excluded, a warranty on something already retired isn't actionable. The
 * caller passes the widest configured window and filters to the narrower ones client-side.
 * Phase 7's notification trigger reuses this. */
export async function listWarrantyExpiring(
  withinDays: number,
  requester: AssetRequester,
  limit = 50,
): Promise<WarrantyExpiringItem[]> {
  const result = await query<{
    id: string;
    asset_tag: string;
    name: string;
    department_name: string;
    warranty_expiry: Date | string;
    days_remaining: number;
  }>(
    `SELECT a.id, a.asset_tag, a.name, d.name AS department_name, a.warranty_expiry,
            (a.warranty_expiry - CURRENT_DATE)::int AS days_remaining
     FROM assets a
     JOIN departments d ON d.id = a.department_id
     JOIN asset_statuses st ON st.id = a.status_id
     WHERE a.deleted_at IS NULL AND st.name <> 'disposed' AND ${SCOPE}
       AND a.warranty_expiry BETWEEN CURRENT_DATE AND CURRENT_DATE + $3::int
     ORDER BY a.warranty_expiry, a.asset_tag LIMIT $4`,
    [...scopeParams(requester), withinDays, limit],
  );
  return result.rows.map((r) => ({
    id: r.id,
    assetTag: r.asset_tag,
    name: r.name,
    departmentName: r.department_name,
    warrantyExpiry: toDateOnlyString(r.warranty_expiry)!,
    daysRemaining: r.days_remaining,
  }));
}

/** How many non-disposed assets have a warranty ending within each of `windows` days (today
 * inclusive), in the same order: the uncapped totals behind listWarrantyExpiring's capped list. */
export async function countWarrantyExpiring(
  windows: number[],
  requester: AssetRequester,
): Promise<number[]> {
  const result = await query<{ counts: string[] }>(
    `SELECT array_agg(x.n ORDER BY t.i) AS counts
     FROM unnest($3::int[]) WITH ORDINALITY AS t(w, i)
     CROSS JOIN LATERAL (
       SELECT count(*) AS n
       FROM assets a JOIN asset_statuses st ON st.id = a.status_id
       WHERE a.deleted_at IS NULL AND st.name <> 'disposed' AND ${SCOPE}
         AND a.warranty_expiry BETWEEN CURRENT_DATE AND CURRENT_DATE + t.w
     ) x`,
    [...scopeParams(requester), windows],
  );
  return result.rows[0].counts.map(Number);
}

export async function listRecentActivity(
  requester: AssetRequester,
  limit = 10,
): Promise<RecentActivityItem[]> {
  const result = await query<{
    id: number;
    asset_id: string;
    asset_tag: string;
    asset_name: string;
    action_type: string;
    field_name: string | null;
    note: string | null;
    performed_by_name: string;
    performed_at: Date | string;
  }>(
    `SELECT l.id, l.asset_id, a.asset_tag, a.name AS asset_name, l.action_type, l.field_name,
            l.note, u.full_name AS performed_by_name, l.performed_at
     FROM asset_audit_log l
     JOIN assets a ON a.id = l.asset_id
     JOIN users u ON u.id = l.performed_by
     WHERE a.deleted_at IS NULL AND ${SCOPE}
     ORDER BY l.performed_at DESC, l.id DESC LIMIT $3`,
    [...scopeParams(requester), limit],
  );
  return result.rows.map((r) => ({
    id: r.id,
    assetId: r.asset_id,
    assetTag: r.asset_tag,
    assetName: r.asset_name,
    actionType: r.action_type,
    fieldName: r.field_name,
    note: r.note,
    performedByName: r.performed_by_name,
    performedAt: toIsoString(r.performed_at)!,
  }));
}

/** Assets whose status is in_repair, the same set the dashboard's "In repair" tile counts, most
 * recently sent to repair first. Each carries its open maintenance record, if one is in progress
 * (an asset can be set to in_repair by hand, or a service can be under way without the status).
 * `since` is when the asset last moved into in_repair, from the audit log, or when it was
 * registered if it was created in that status. */
export async function listAssetsInRepair(
  requester: AssetRequester,
  limit = 20,
): Promise<AssetInRepairItem[]> {
  const result = await query<{
    asset_id: string;
    asset_tag: string;
    asset_name: string;
    maintenance_type: string | null;
    vendor_name: string | null;
    since: Date | string;
  }>(
    `SELECT a.id AS asset_id, a.asset_tag, a.name AS asset_name,
            m.maintenance_type, v.name AS vendor_name,
            COALESCE(
              (SELECT max(l.performed_at) FROM asset_audit_log l
               WHERE l.asset_id = a.id AND l.action_type = 'status_change'
                 AND l.new_value = a.status_id::text),
              a.created_at) AS since
     FROM assets a
     JOIN asset_statuses st ON st.id = a.status_id
     LEFT JOIN LATERAL (
       SELECT mm.maintenance_type, mm.vendor_id FROM asset_maintenance mm
       WHERE mm.asset_id = a.id AND mm.status = 'in_progress'
       ORDER BY (mm.maintenance_type = 'repair') DESC, mm.updated_at DESC LIMIT 1
     ) m ON true
     LEFT JOIN vendors v ON v.id = m.vendor_id
     WHERE st.name = 'in_repair' AND a.deleted_at IS NULL AND ${SCOPE}
     ORDER BY since DESC, a.asset_tag LIMIT $3`,
    [...scopeParams(requester), limit],
  );
  return result.rows.map((r) => ({
    assetId: r.asset_id,
    assetTag: r.asset_tag,
    assetName: r.asset_name,
    maintenanceType: r.maintenance_type,
    vendorName: r.vendor_name,
    since: toIsoString(r.since)!,
  }));
}

/** Age bands and refresh outlook for non-disposed assets (see LifecycleOverview). Age runs from
 * purchase_date; end of life is purchase_date + useful_life_months. */
export async function getLifecycleOverview(
  requester: AssetRequester,
  dueWithinMonths = 6,
  limit = 5,
): Promise<LifecycleOverview> {
  const params = [...scopeParams(requester), dueWithinMonths];
  const live = `FROM assets a JOIN asset_statuses st ON st.id = a.status_id
     WHERE a.deleted_at IS NULL AND st.name <> 'disposed' AND ${SCOPE}`;
  const endOfLife = `(a.purchase_date + make_interval(months => a.useful_life_months))::date`;
  const [counts, due] = await Promise.all([
    query<Record<string, string>>(
      `SELECT
         count(*) FILTER (WHERE a.purchase_date > CURRENT_DATE - interval '1 year') AS under_1,
         count(*) FILTER (WHERE a.purchase_date <= CURRENT_DATE - interval '1 year'
                            AND a.purchase_date > CURRENT_DATE - interval '3 years') AS y1_3,
         count(*) FILTER (WHERE a.purchase_date <= CURRENT_DATE - interval '3 years'
                            AND a.purchase_date > CURRENT_DATE - interval '5 years') AS y3_5,
         count(*) FILTER (WHERE a.purchase_date <= CURRENT_DATE - interval '5 years') AS over_5,
         count(*) FILTER (WHERE a.purchase_date IS NULL) AS unknown,
         count(*) FILTER (WHERE ${endOfLife} <= CURRENT_DATE) AS past_life,
         count(*) FILTER (WHERE ${endOfLife} > CURRENT_DATE
                            AND ${endOfLife} <= CURRENT_DATE + make_interval(months => $3::int)) AS due_soon
       ${live}`,
      params,
    ),
    query<{
      id: string;
      asset_tag: string;
      name: string;
      end_of_life: Date | string;
      days_remaining: number;
    }>(
      `SELECT a.id, a.asset_tag, a.name, ${endOfLife} AS end_of_life,
              (${endOfLife} - CURRENT_DATE)::int AS days_remaining
       ${live} AND ${endOfLife} <= CURRENT_DATE + make_interval(months => $3::int)
       ORDER BY end_of_life, a.asset_tag LIMIT $4`,
      [...params, limit],
    ),
  ]);
  const c = counts.rows[0];
  return {
    ageBands: [
      { label: "Under 1 year", count: Number(c.under_1) },
      { label: "1–3 years", count: Number(c.y1_3) },
      { label: "3–5 years", count: Number(c.y3_5) },
      { label: "Over 5 years", count: Number(c.over_5) },
    ],
    unknownAge: Number(c.unknown),
    pastUsefulLife: Number(c.past_life),
    dueSoon: Number(c.due_soon),
    dueWithinMonths,
    refreshDue: due.rows.map((r) => ({
      id: r.id,
      assetTag: r.asset_tag,
      name: r.name,
      endOfLife: toDateOnlyString(r.end_of_life)!,
      daysRemaining: r.days_remaining,
    })),
  };
}

/** Assets added (by when they were registered, imports included) and disposed (by disposal
 * date) in each of the last `months` calendar months, this month included, oldest first.
 * Every month is present, with zeros when nothing happened. */
export async function listMonthlyMovement(
  requester: AssetRequester,
  months = 12,
): Promise<MonthlyMovement[]> {
  const result = await query<{
    month: string;
    added: string;
    disposed: string;
  }>(
    `WITH months AS (
       SELECT generate_series(
         date_trunc('month', CURRENT_DATE) - make_interval(months => $3::int - 1),
         date_trunc('month', CURRENT_DATE),
         interval '1 month'
       )::date AS month
     )
     SELECT to_char(m.month, 'YYYY-MM') AS month,
       (SELECT count(*) FROM assets a
        WHERE a.deleted_at IS NULL AND ${SCOPE}
          AND date_trunc('month', a.created_at)::date = m.month) AS added,
       (SELECT count(*) FROM asset_disposals dp JOIN assets a ON a.id = dp.asset_id
        WHERE a.deleted_at IS NULL AND ${SCOPE}
          AND date_trunc('month', dp.disposal_date)::date = m.month) AS disposed
     FROM months m ORDER BY m.month`,
    [...scopeParams(requester), months],
  );
  return result.rows.map((r) => ({
    month: r.month,
    added: Number(r.added),
    disposed: Number(r.disposed),
  }));
}

/** The Specifications tab: live, non-disposed assets in scope (optionally only `categoryIds`),
 * counted per RAM / storage / processor / OS option, with how many have nothing recorded for each.
 * Only options in use are listed, in each list's own sort order (sizes read smallest first). */
export async function getSpecificationBreakdown(
  requester: AssetRequester,
  categoryIds: number[],
): Promise<SpecificationBreakdown> {
  const params = [
    ...scopeParams(requester),
    categoryIds.length ? categoryIds : null,
  ];
  const LIVE = `a.deleted_at IS NULL AND ${SCOPE} AND ($3::int[] IS NULL OR a.category_id = ANY($3))
    AND a.status_id IN (SELECT id FROM asset_statuses WHERE name <> 'disposed')`;
  const [options, totals] = await Promise.all([
    query<CountRow & { kind: SpecKind }>(
      `SELECT so.id, so.kind, so.name, count(*) AS count
       FROM specification_options so
       JOIN assets a ON so.id = CASE so.kind
         WHEN 'ram' THEN a.ram_option_id
         WHEN 'storage' THEN a.storage_option_id
         WHEN 'processor' THEN a.processor_option_id
         WHEN 'os' THEN a.os_option_id END
       WHERE ${LIVE}
       GROUP BY so.id ORDER BY so.sort_order, lower(so.name)`,
      params,
    ),
    query<{
      total: string;
      any_recorded: string;
      ram: string;
      storage: string;
      processor: string;
      os: string;
    }>(
      `SELECT count(*) AS total,
              count(*) FILTER (WHERE a.ram_option_id IS NOT NULL OR a.storage_option_id IS NOT NULL
                OR a.processor_option_id IS NOT NULL OR a.os_option_id IS NOT NULL) AS any_recorded,
              count(*) FILTER (WHERE a.ram_option_id IS NULL) AS ram,
              count(*) FILTER (WHERE a.storage_option_id IS NULL) AS storage,
              count(*) FILTER (WHERE a.processor_option_id IS NULL) AS processor,
              count(*) FILTER (WHERE a.os_option_id IS NULL) AS os
       FROM assets a WHERE ${LIVE}`,
      params,
    ),
  ]);
  const t = totals.rows[0];
  const kinds = {} as SpecificationBreakdown["kinds"];
  for (const kind of SPEC_KINDS) {
    kinds[kind] = {
      options: toCounts(options.rows.filter((r) => r.kind === kind)),
      notRecorded: Number(t[kind]),
    };
  }
  return { total: Number(t.total), anyRecorded: Number(t.any_recorded), kinds };
}

/** The Categories tab: every live asset in scope (optionally only `categoryIds`) counted per
 * category against its status, and, leaving disposed assets out, against its condition, whether
 * it was bought new or refurbished, and its warranty cover today. One pass over the assets. */
export async function getCategoryBreakdown(
  requester: AssetRequester,
  categoryIds: number[],
): Promise<CategoryBreakdown> {
  const params = [
    ...scopeParams(requester),
    categoryIds.length ? categoryIds : null,
  ];
  const result = await query<{
    dimension: CategoryDimension;
    category_id: number;
    key: string;
    count: string;
  }>(
    `WITH scoped AS (
       SELECT a.category_id, a.status_id, a.condition_id, a.acquisition_type, a.warranty_expiry,
              st.name = 'disposed' AS disposed
       FROM assets a JOIN asset_statuses st ON st.id = a.status_id
       WHERE a.deleted_at IS NULL AND ${SCOPE} AND ($3::int[] IS NULL OR a.category_id = ANY($3))
     )
     SELECT 'status' AS dimension, category_id, status_id::text AS key, count(*) AS count
       FROM scoped GROUP BY 2, 3
     UNION ALL
     SELECT 'condition', category_id, condition_id::text, count(*)
       FROM scoped WHERE NOT disposed GROUP BY 2, 3
     UNION ALL
     SELECT 'acquisition', category_id, COALESCE(acquisition_type, 'none'), count(*)
       FROM scoped WHERE NOT disposed GROUP BY 2, 3
     UNION ALL
     SELECT 'warranty', category_id,
            CASE WHEN warranty_expiry IS NULL THEN 'none'
                 WHEN warranty_expiry >= CURRENT_DATE THEN 'active' ELSE 'expired' END,
            count(*)
       FROM scoped WHERE NOT disposed GROUP BY 2, 3`,
    params,
  );
  const used = [...new Set(result.rows.map((r) => r.category_id))];
  const categories = used.length
    ? await query<{ id: number; name: string }>(
        `SELECT c.id, ${withParent("c")} AS name
         FROM categories c LEFT JOIN categories p ON p.id = c.parent_category_id
         WHERE c.id = ANY($1::int[]) ORDER BY 2`,
        [used],
      )
    : { rows: [] };
  const counts: CategoryBreakdown["counts"] = {
    status: [],
    condition: [],
    acquisition: [],
    warranty: [],
  };
  for (const r of result.rows) {
    counts[r.dimension].push({
      categoryId: r.category_id,
      key: r.key,
      count: Number(r.count),
    });
  }
  return { categories: categories.rows, counts };
}

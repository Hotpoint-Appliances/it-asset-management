import { query } from "./query";

/** Audit `field_name` -> the table (and display column) its old/new values are ids into, shared
 * by every audit log: asset_audit_log, accessory_audit_log and system_audit_log. Only these
 * constants are interpolated into SQL, never request data. */
export const AUDIT_LOOKUPS: Record<string, { table: string; column: string }> =
  {
    category_id: { table: "categories", column: "name" },
    location_id: { table: "locations", column: "name" },
    department_id: { table: "departments", column: "name" },
    condition_id: { table: "asset_conditions", column: "name" },
    status_id: { table: "asset_statuses", column: "name" },
    vendor_id: { table: "vendors", column: "name" },
    assigned_user_id: { table: "users", column: "full_name" },
    ram_option_id: { table: "specification_options", column: "name" },
    storage_option_id: { table: "specification_options", column: "name" },
    processor_option_id: { table: "specification_options", column: "name" },
    os_option_id: { table: "specification_options", column: "name" },
    accessory_type_id: { table: "accessory_types", column: "name" },
    // system_audit_log only: users and the Settings tree fields.
    role_id: { table: "roles", column: "name" },
    parent_category_id: { table: "categories", column: "name" },
    parent_location_id: { table: "locations", column: "name" },
  };

/** Resolves `<alias>.<col>` to a display name for id-backed fields (comparing id::text so a
 * stale or malformed value can never raise a cast error), falling back to the raw value when the
 * row it pointed at no longer exists. */
export const resolvedAuditValue = (
  col: "old_value" | "new_value",
  alias = "l",
) =>
  `CASE ${alias}.field_name ${Object.entries(AUDIT_LOOKUPS)
    .map(
      ([field, { table, column }]) =>
        `WHEN '${field}' THEN COALESCE((SELECT x.${column} FROM ${table} x WHERE x.id::text = ${alias}.${col}), ${alias}.${col})`,
    )
    .join(" ")} ELSE ${alias}.${col} END`;

/** The display name for one id-backed value right now, or the value itself when the field isn't
 * id-backed or the row is gone. Used when a snapshot is frozen into a created/deleted row. */
export async function resolveAuditValue(
  fieldName: string,
  value: string | null,
): Promise<string | null> {
  const lookup = AUDIT_LOOKUPS[fieldName];
  if (!lookup || value == null) return value;
  const result = await query<{ name: string }>(
    `SELECT x.${lookup.column} AS name FROM ${lookup.table} x WHERE x.id::text = $1`,
    [value],
  );
  return result.rows[0]?.name ?? value;
}

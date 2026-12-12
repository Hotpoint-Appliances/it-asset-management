import { query } from "./query";
import { resolveAuditValue } from "./auditLookups";

/** Writes system_audit_log (migration 018): user management, Settings lookups and sign-ins, the
 * events the asset and accessory logs don't cover. Settings routes wrap their write in
 * auditCreate / auditUpdate / auditDelete, which snapshot the row with to_jsonb before and after
 * and record what changed, so no lookup module needs its own audit code.
 *
 * Unlike the asset log, these rows aren't written in the change's transaction: a failed audit
 * write is logged to the console and never fails a change that has already been saved. */

export type SystemEntityType =
  | "user"
  | "category"
  | "location"
  | "department"
  | "vendor"
  | "asset_status"
  | "asset_condition"
  | "specification_option"
  | "accessory_type";

/** Table, label column and columns never worth recording (secrets and bookkeeping). Only these
 * constants are interpolated into SQL. */
const ENTITIES: Record<
  SystemEntityType,
  { table: string; label: string; ignore?: string[] }
> = {
  user: {
    table: "users",
    label: "full_name",
    ignore: ["password_hash", "password_changed_at", "last_login_at"],
  },
  category: { table: "categories", label: "name" },
  location: { table: "locations", label: "name" },
  department: { table: "departments", label: "name" },
  vendor: { table: "vendors", label: "name" },
  asset_status: { table: "asset_statuses", label: "name" },
  asset_condition: { table: "asset_conditions", label: "name" },
  specification_option: { table: "specification_options", label: "name" },
  accessory_type: {
    table: "accessory_types",
    label: "name",
    ignore: ["low_stock_alerted_at"],
  },
};

const ALWAYS_IGNORED = ["id", "created_at", "updated_at"];

type Snapshot = Record<string, unknown>;

export interface SystemAuditEvent {
  entityType: SystemEntityType | "auth";
  entityId: string | null;
  entityLabel: string | null;
  actionType: string;
  fieldName?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  note?: string | null;
  ip?: string | null;
  /** Null only for a failed sign-in with an email no account has. */
  performedBy: string | null;
}

export async function logSystemEvent(event: SystemAuditEvent): Promise<void> {
  try {
    await query(
      `INSERT INTO system_audit_log (entity_type, entity_id, entity_label, action_type,
         field_name, old_value, new_value, note, ip_address, performed_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        event.entityType,
        event.entityId,
        event.entityLabel,
        event.actionType,
        event.fieldName ?? null,
        event.oldValue ?? null,
        event.newValue ?? null,
        event.note ?? null,
        event.ip ?? null,
        event.performedBy,
      ],
    );
  } catch (err) {
    console.error("[system-audit] write failed", event.actionType, err);
  }
}

async function snapshot(
  type: SystemEntityType,
  id: string | number,
): Promise<Snapshot | null> {
  const result = await query<{ row: Snapshot }>(
    `SELECT to_jsonb(t) AS row FROM ${ENTITIES[type].table} t WHERE t.id::text = $1`,
    [String(id)],
  );
  return result.rows[0]?.row ?? null;
}

function asText(value: unknown): string | null {
  if (value == null) return null;
  return typeof value === "string" ? value : JSON.stringify(value);
}

function trackedFields(type: SystemEntityType, row: Snapshot): string[] {
  const ignored = [...ALWAYS_IGNORED, ...(ENTITIES[type].ignore ?? [])];
  return Object.keys(row).filter((k) => !ignored.includes(k));
}

/** The record's fields with ids resolved to names as they are now, frozen as JSON into a created
 * or deleted row: a deleted lookup's details stay readable after the row is gone. */
async function describe(
  type: SystemEntityType,
  row: Snapshot,
): Promise<string> {
  const out: Record<string, string> = {};
  for (const field of trackedFields(type, row)) {
    const value = await resolveAuditValue(field, asText(row[field]));
    if (value != null && value !== "") out[field] = value;
  }
  return JSON.stringify(out);
}

const labelOf = (type: SystemEntityType, row: Snapshot) =>
  asText(row[ENTITIES[type].label]);

/** Logs a record that has just been created. */
export async function auditCreate(
  type: SystemEntityType,
  id: string | number,
  performedBy: string,
): Promise<void> {
  try {
    const row = await snapshot(type, id);
    if (!row) return;
    await logSystemEvent({
      entityType: type,
      entityId: String(id),
      entityLabel: labelOf(type, row),
      actionType: "created",
      newValue: await describe(type, row),
      performedBy,
    });
  } catch (err) {
    console.error("[system-audit] create snapshot failed", type, err);
  }
}

/** Runs an update and logs one row per changed field; nothing when `run` returns null (not
 * found). `is_active` reads as activated/deactivated rather than a field change. */
export async function auditUpdate<T>(
  type: SystemEntityType,
  id: string | number,
  performedBy: string,
  run: () => Promise<T | null>,
  extra?: { actionType: string; note?: string },
): Promise<T | null> {
  const before = await snapshot(type, id).catch(() => null);
  const result = await run();
  if (result == null || !before) return result;
  try {
    const after = await snapshot(type, id);
    if (!after) return result;
    const label = labelOf(type, after);
    for (const field of trackedFields(type, after)) {
      const oldValue = asText(before[field]);
      const newValue = asText(after[field]);
      if (oldValue === newValue) continue;
      const activeToggle = field === "is_active";
      await logSystemEvent({
        entityType: type,
        entityId: String(id),
        entityLabel: label,
        actionType: activeToggle
          ? after[field]
            ? "activated"
            : "deactivated"
          : "updated",
        fieldName: activeToggle ? null : field,
        oldValue: activeToggle ? null : oldValue,
        newValue: activeToggle ? null : newValue,
        performedBy,
      });
    }
    if (extra) {
      await logSystemEvent({
        entityType: type,
        entityId: String(id),
        entityLabel: label,
        actionType: extra.actionType,
        note: extra.note ?? null,
        performedBy,
      });
    }
  } catch (err) {
    console.error("[system-audit] update diff failed", type, err);
  }
  return result;
}

/** Runs a delete and, when it removed the row, logs it with the record's last details. */
export async function auditDelete(
  type: SystemEntityType,
  id: string | number,
  performedBy: string,
  run: () => Promise<boolean>,
): Promise<boolean> {
  const before = await snapshot(type, id).catch(() => null);
  let details: string | null = null;
  if (before) details = await describe(type, before).catch(() => null);
  const deleted = await run();
  if (deleted && before) {
    await logSystemEvent({
      entityType: type,
      entityId: String(id),
      entityLabel: labelOf(type, before),
      actionType: "deleted",
      oldValue: details,
      performedBy,
    });
  }
  return deleted;
}

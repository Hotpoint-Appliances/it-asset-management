/** The audit log's vocabulary, shared by the asset timeline, the dashboard's recent activity and
 * the admin audit log page (/audit-log). Pure, so client components import it too. */

import { acquisitionLabel } from "@/lib/acquisition";
import { auditFieldName } from "@/lib/auditFieldName";
import { formatLookupName } from "@/lib/badgeVariants";

/** asset_audit_log action types. */
export const ACTION_LABELS: Record<string, string> = {
  created: "Created",
  updated: "Updated",
  location_change: "Location changed",
  department_change: "Department changed",
  owner_change: "Owner changed",
  condition_change: "Condition changed",
  status_change: "Status changed",
  disposed: "Disposed",
  deleted: "Deleted",
  accessory_added: "Accessory added",
  accessory_removed: "Accessory removed",
  accessory_updated: "Accessory updated",
  issue_form_sent: "Issue form sent",
  issue_form_resent: "Issue form re-sent",
  issue_form_voided: "Issue form voided",
  issue_form_expired: "Issue form expired",
  issue_form_acknowledged: "Issue form acknowledged",
  issue_form_disputed: "Issue form disputed",
};

/** Done by the recipient or the system, so the row's required performed_by (the person who
 * triggered the form) isn't who acted. The note says who did. */
export const NO_ACTOR_ACTIONS = [
  "issue_form_expired",
  "issue_form_acknowledged",
  "issue_form_disputed",
];

/** Who a NO_ACTOR_ACTIONS row shows as having acted. */
export function noActorLabel(actionType: string): string {
  return actionType === "issue_form_expired" ? "System" : "Recipient";
}

/** The five kinds of record the audit log page covers, in display order. */
export const AUDIT_RECORD_TYPES = [
  "asset",
  "accessory",
  "user",
  "settings",
  "sign_in",
] as const;

export type AuditRecordType = (typeof AUDIT_RECORD_TYPES)[number];

export const RECORD_TYPE_LABELS: Record<AuditRecordType, string> = {
  asset: "Asset",
  accessory: "Accessory",
  user: "User",
  settings: "Settings",
  sign_in: "Sign-in",
};

const ACCESSORY_ACTION_LABELS: Record<string, string> = {
  created: "Received",
  attached: "Added to an asset",
  detached: "Removed from an asset",
  updated: "Updated",
  deleted: "Deleted",
  disposed: "Disposed",
};

/** user and Settings rows (system_audit_log). */
const SYSTEM_ACTION_LABELS: Record<string, string> = {
  created: "Created",
  updated: "Updated",
  deleted: "Deleted",
  activated: "Reactivated",
  deactivated: "Deactivated",
  password_set: "Password set by an admin",
};

const SIGN_IN_ACTION_LABELS: Record<string, string> = {
  sign_in: "Signed in",
  sign_in_failed: "Sign-in failed",
  password_changed: "Password changed",
  password_reset_requested: "Password reset requested",
  password_reset: "Password reset",
};

export function eventLabel(
  recordType: AuditRecordType,
  actionType: string,
): string {
  const labels =
    recordType === "asset"
      ? ACTION_LABELS
      : recordType === "accessory"
        ? ACCESSORY_ACTION_LABELS
        : recordType === "sign_in"
          ? SIGN_IN_ACTION_LABELS
          : SYSTEM_ACTION_LABELS;
  const label = labels[actionType] ?? formatLookupName(actionType);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** system_audit_log entity types under Settings, and where each is managed. */
export const SETTINGS_ENTITIES: Record<
  string,
  { label: string; href: string }
> = {
  category: { label: "Category", href: "/settings/categories" },
  location: { label: "Location", href: "/settings/locations" },
  department: { label: "Department", href: "/settings/departments" },
  vendor: { label: "Vendor", href: "/settings/vendors" },
  asset_status: { label: "Status", href: "/settings/statuses" },
  asset_condition: { label: "Condition", href: "/settings/conditions" },
  specification_option: {
    label: "Specification",
    href: "/settings/specifications",
  },
  accessory_type: {
    label: "Accessory type",
    href: "/settings/accessory-types",
  },
  user: { label: "User", href: "/settings/users" },
};

/** Statuses, conditions and roles are stored as snake_case names. */
const SNAKE_CASE_FIELDS = [
  "status_id",
  "condition_id",
  "role_id",
  "status",
  "condition",
  "kind",
];

/** One stored old/new value as it reads on the page. Ids are already names (resolved in SQL). */
export function formatAuditValue(
  fieldName: string | null,
  value: string | null,
): string {
  if (value == null || value === "") return "none";
  if (fieldName === "acquisition_type") return acquisitionLabel(value) ?? value;
  if (fieldName === "is_active")
    return value === "true" ? "active" : "inactive";
  if (fieldName && SNAKE_CASE_FIELDS.includes(fieldName))
    return formatLookupName(value);
  return value;
}

/** created / deleted Settings and user rows freeze the record's fields as JSON: these are they,
 * as label/value pairs, or null for any other row. */
export function snapshotFields(
  value: string | null,
): { field: string; label: string; value: string }[] | null {
  if (!value || !value.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(value) as Record<string, string>;
    return Object.entries(parsed).map(([field, v]) => ({
      field,
      label: auditFieldName(field),
      value: formatAuditValue(field, v),
    }));
  } catch {
    return null;
  }
}

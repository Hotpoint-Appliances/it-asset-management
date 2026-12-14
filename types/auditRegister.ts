import type { AuditRecordType } from "@/lib/audit/events";

/** One row of the admin audit log page, normalised from asset_audit_log, accessory_audit_log or
 * system_audit_log (lib/db/auditRegister.ts). */
export interface AuditEvent {
  /** Unique across the three logs: "a12", "c7", "s3". */
  key: string;
  recordType: AuditRecordType;
  actionType: string;
  /** system_audit_log's entity_type (category, vendor, user, auth…); null for the other logs. */
  entityType: string | null;
  /** Asset or accessory id, Settings row id, or user id. */
  entityId: string | null;
  /** Asset tag, accessory tag or sign-in email. */
  entityRef: string | null;
  /** Asset name, accessory type, or the record's name as it was. */
  entityLabel: string | null;
  /** The asset or accessory has since been deleted. */
  entityDeleted: boolean;
  /** The asset an accessory was attached to or removed from. */
  relatedAssetId: string | null;
  relatedAssetTag: string | null;
  fieldName: string | null;
  /** Ids already resolved to names. */
  oldValue: string | null;
  newValue: string | null;
  note: string | null;
  ipAddress: string | null;
  /** Null for a failed sign-in with an unknown email, and for rows the recipient or the system
   * acted on (see NO_ACTOR_ACTIONS). */
  performedById: string | null;
  performedByName: string | null;
  performedAt: string;
}

export interface AuditSummary {
  total: number;
  people: number;
  failedSignIns: number;
  deletions: number;
}

export interface AuditFilterOptions {
  /** "<recordType>:<actionType>" values that occur in the log. */
  actions: { recordType: AuditRecordType; actionType: string }[];
  people: { id: string; name: string }[];
}

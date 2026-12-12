/** The audit log page (/audit-log): its filters and page size, parsed from the URL. Shared by the
 * page and the Excel export so both read the same query string. Pure: the client list imports it
 * too. The SQL lives in lib/db/auditRegister.ts. */

import { ASSET_PAGE_SIZES, DEFAULT_ASSET_PAGE_SIZE } from "@/lib/assetPageSize";
import { AUDIT_RECORD_TYPES, type AuditRecordType } from "./events";

export interface AuditLogFilters {
  recordTypes: AuditRecordType[];
  /** "<recordType>:<actionType>", e.g. "sign_in:sign_in_failed": the same action type means
   * different things on different records. */
  actions: string[];
  /** User ids of who acted. */
  performedBy: string[];
  /** Inclusive, "YYYY-MM-DD". */
  from: string | null;
  to: string | null;
  search: string | null;
}

/** URL keys for the filters. */
export const AUDIT_FILTER_KEYS = [
  "type",
  "action",
  "by",
  "from",
  "to",
  "search",
] as const;

export const AUDIT_PAGE_SIZES = ASSET_PAGE_SIZES;
export const DEFAULT_AUDIT_PAGE_SIZE = DEFAULT_ASSET_PAGE_SIZE;

/** The summary strip's quick filters, as `action` values. */
export const FAILED_SIGN_IN_ACTIONS = ["sign_in:sign_in_failed"];
export const DELETION_ACTIONS = [
  "asset:deleted",
  "accessory:deleted",
  "user:deleted",
  "settings:deleted",
];

type Params = Record<string, string | string[] | undefined>;

function all(params: Params, key: string): string[] {
  const value = params[key];
  if (value === undefined) return [];
  return (Array.isArray(value) ? value : [value]).filter(Boolean);
}

function dateOnly(value: string | undefined): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** Unknown values are dropped rather than rejected, so a stale or hand-edited link still loads. */
export function parseAuditLogFilters(params: Params): AuditLogFilters {
  return {
    recordTypes: all(params, "type").filter((t): t is AuditRecordType =>
      (AUDIT_RECORD_TYPES as readonly string[]).includes(t),
    ),
    actions: all(params, "action").filter((a) => /^[a-z_]+:[a-z_]+$/.test(a)),
    performedBy: all(params, "by").filter((id) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      ),
    ),
    from: dateOnly(all(params, "from")[0]),
    to: dateOnly(all(params, "to")[0]),
    search: all(params, "search")[0]?.trim() || null,
  };
}

export function parseAuditPageSize(value: string | null): number {
  const n = Number(value);
  return (AUDIT_PAGE_SIZES as readonly number[]).includes(n)
    ? n
    : DEFAULT_AUDIT_PAGE_SIZE;
}

/** Whether `selected` is exactly `preset`, in any order. */
export function isExactly(selected: string[], preset: string[]): boolean {
  return (
    selected.length === preset.length &&
    preset.every((a) => selected.includes(a))
  );
}

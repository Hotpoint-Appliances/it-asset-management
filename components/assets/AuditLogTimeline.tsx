import * as React from "react";
import {
  ClockCounterClockwiseIcon,
  MagnifyingGlassMinusIcon,
} from "@phosphor-icons/react/ssr";
import { ListSearchInput, matchesQuery } from "@/components/ui/ListSearch";
import { Pagination } from "@/components/shared/Pagination";
import { usePagination } from "@/lib/hooks/usePagination";
import { EmptyState } from "@/components/shared/EmptyState";
import { formatLookupName } from "@/lib/badgeVariants";
import { acquisitionLabel } from "@/lib/acquisition";
import { formatDateTime } from "@/lib/format";
import { auditFieldName } from "@/lib/auditFieldName";
import type { AssetAuditLogEntry } from "@/types/auditLog";
import type { Location } from "@/types/location";
import type { Department } from "@/types/department";
import type { AssetCondition } from "@/types/assetCondition";
import type { AssetStatus } from "@/types/assetStatus";

const PAGE_SIZE = 10;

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
const NO_ACTOR_ACTIONS = [
  "issue_form_expired",
  "issue_form_acknowledged",
  "issue_form_disputed",
];

/** Which lookup table (if any) a tracked field's old_value/new_value is an id into, resolved
 * against the id->name maps built below so the timeline shows "Warehouse A", not "5". */
const LOOKUP_BY_FIELD: Record<string, keyof AuditLookups> = {
  location_id: "locations",
  department_id: "departments",
  condition_id: "conditions",
  status_id: "statuses",
};

interface AuditLookups {
  locations: Record<number, string>;
  departments: Record<number, string>;
  conditions: Record<number, string>;
  statuses: Record<number, string>;
}

function toMap(items: { id: number; name: string }[]): Record<number, string> {
  return Object.fromEntries(items.map((i) => [i.id, i.name]));
}

function formatValue(
  fieldName: string | null,
  value: string | null,
  label: string | null,
  lookups: AuditLookups,
): string {
  if (value == null) return "N/A";
  if (label) return label;
  // Resolved in SQL (lib/db/auditLog.ts); no label means the option was deleted since.
  if (fieldName?.endsWith("_option_id")) return "deleted option";
  if (fieldName === "acquisition_type") return acquisitionLabel(value) ?? value;
  const lookupKey = fieldName ? LOOKUP_BY_FIELD[fieldName] : undefined;
  if (lookupKey) {
    const id = Number(value);
    const name = lookups[lookupKey][id];
    if (name) return formatLookupName(name);
  }
  return value;
}

function describe(entry: AssetAuditLogEntry, lookups: AuditLookups): string {
  const label =
    ACTION_LABELS[entry.actionType] ?? formatLookupName(entry.actionType);
  if (!entry.fieldName) return label;
  // Accessory rows store display snapshots ("Charger × 2"), see lib/db/assetAccessories.ts.
  if (entry.fieldName === "accessory") {
    if (entry.oldValue && entry.newValue)
      return `${label}: ${entry.oldValue} → ${entry.newValue}`;
    return `${label}: ${entry.newValue ?? entry.oldValue}`;
  }
  if (entry.fieldName === "issue_form") return `${label}: ${entry.newValue}`;
  const field = auditFieldName(entry.fieldName);
  const oldValue = formatValue(
    entry.fieldName,
    entry.oldValue,
    entry.oldValueLabel,
    lookups,
  );
  const newValue = formatValue(
    entry.fieldName,
    entry.newValue,
    entry.newValueLabel,
    lookups,
  );
  return `${label} (${field}): ${oldValue} → ${newValue}`;
}

/** Audit Log tab (phase-5-asset-lifecycle Step 6), the payoff of the unified audit log design
 * (itam-schema-reference point 1): one query (lib/db/auditLog.ts's listAuditLogForAsset), one
 * component, covers every action type recorded by phase-4 and this phase alike. Takes the same
 * lookup lists already fetched for the lifecycle dialogs (see app/(dashboard)/assets/[id]/
 * page.tsx) so id-backed old/new values render as names, not raw foreign keys. */
export function AuditLogTimeline({
  entries,
  locations,
  departments,
  conditions,
  statuses,
}: {
  entries: AssetAuditLogEntry[];
  locations: Location[];
  departments: Department[];
  conditions: AssetCondition[];
  statuses: AssetStatus[];
}) {
  const [query, setQuery] = React.useState("");
  const rows = React.useMemo(() => {
    const lookups: AuditLookups = {
      locations: toMap(locations),
      departments: toMap(departments),
      conditions: toMap(conditions),
      statuses: toMap(statuses),
    };
    return entries.map((entry) => ({
      entry,
      description: describe(entry, lookups),
      performedAt: formatDateTime(entry.performedAt),
    }));
  }, [entries, locations, departments, conditions, statuses]);
  // Matches what's on screen: the description, who did it, the note and the timestamp.
  const filtered = rows.filter((row) =>
    matchesQuery(
      [
        row.description,
        row.entry.performedByName,
        row.entry.note ?? "",
        row.performedAt,
      ].join(" "),
      query,
    ),
  );
  const pagination = usePagination(filtered, PAGE_SIZE);

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={ClockCounterClockwiseIcon}
        title="No history yet"
        description="Actions on this asset will appear here."
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="sm:max-w-xs">
        <ListSearchInput
          value={query}
          onValueChange={(value) => {
            setQuery(value);
            pagination.setPage(1);
          }}
          placeholder="Search history…"
          aria-label="Search audit log"
        />
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          icon={MagnifyingGlassMinusIcon}
          title="No matching entries"
          description="Try a different search term."
        />
      ) : (
        <ol className="flex flex-col gap-3">
          {pagination.pageItems.map(({ entry, description, performedAt }) => (
            <li
              key={entry.id}
              className="border-border flex flex-col gap-1 rounded-lg border p-3 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{description}</span>
                <span className="text-muted-foreground text-xs">
                  {performedAt}
                </span>
              </div>
              {!NO_ACTOR_ACTIONS.includes(entry.actionType) && (
                <span className="text-muted-foreground text-xs">
                  by {entry.performedByName}
                </span>
              )}
              {entry.note && <p className="text-sm">{entry.note}</p>}
            </li>
          ))}
        </ol>
      )}
      <Pagination {...pagination} noun="entries" />
    </div>
  );
}

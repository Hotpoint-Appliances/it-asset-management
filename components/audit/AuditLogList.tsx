"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  CaretDownIcon,
  ClockCounterClockwiseIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/DatePicker";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/Table";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { RefreshButton } from "@/components/shared/RefreshButton";
import { EmptyState } from "@/components/shared/EmptyState";
import { FilterChip } from "@/components/shared/FilterChip";
import { MultiSelectFilter } from "@/components/shared/MultiSelectFilter";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import { formatDateTime } from "@/lib/format";
import { auditFieldName } from "@/lib/auditFieldName";
import {
  AUDIT_RECORD_TYPES,
  NO_ACTOR_ACTIONS,
  RECORD_TYPE_LABELS,
  SETTINGS_ENTITIES,
  eventLabel,
  formatAuditValue,
  noActorLabel,
  snapshotFields,
} from "@/lib/audit/events";
import {
  AUDIT_FILTER_KEYS,
  AUDIT_PAGE_SIZES,
  DEFAULT_AUDIT_PAGE_SIZE,
  DELETION_ACTIONS,
  FAILED_SIGN_IN_ACTIONS,
  isExactly,
} from "@/lib/audit/register";
import { cn } from "@/lib/utils";
import type {
  AuditEvent,
  AuditFilterOptions,
  AuditSummary,
} from "@/types/auditRegister";

interface AuditLogListProps {
  events: AuditEvent[];
  total: number;
  page: number;
  pageSize: number;
  summary: AuditSummary;
  options: AuditFilterOptions;
}

export function AuditLogList({
  events,
  total,
  page,
  pageSize,
  summary,
  options,
}: AuditLogListProps) {
  const router = useRouteLoadingRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get("search") ?? "";
  const [search, setSearch] = React.useState(urlSearch);
  // Back/forward changes the URL without remounting the page, so the box follows it.
  const [prevUrlSearch, setPrevUrlSearch] = React.useState(urlSearch);
  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    setSearch(urlSearch);
  }
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());

  const selectedActions = searchParams.getAll("action");
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";

  function pushParams(params: URLSearchParams) {
    params.delete("page");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function update(mutate: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    mutate(params);
    pushParams(params);
  }

  function setMulti(key: string, values: string[]) {
    update((params) => {
      params.delete(key);
      values.forEach((v) => params.append(key, v));
    });
  }

  function setSingle(key: string, value: string | null) {
    update((params) => {
      if (value) params.set(key, value);
      else params.delete(key);
    });
  }

  /** A summary chip sets the event filter to its preset, or clears it when already on. */
  function toggleActions(preset: string[]) {
    setMulti("action", isExactly(selectedActions, preset) ? [] : preset);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSingle("search", search.trim() || null);
  }

  function clearFilters() {
    setSearch("");
    const params = new URLSearchParams();
    const size = searchParams.get("pageSize");
    if (size) params.set("pageSize", size);
    pushParams(params);
  }

  function goToPage(next: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", String(next));
    router.push(`${pathname}?${params.toString()}`);
  }

  /** Keeps the current first row in view, like the assets list. */
  function changePageSize(nextSize: number) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextSize === DEFAULT_AUDIT_PAGE_SIZE) params.delete("pageSize");
    else params.set("pageSize", String(nextSize));
    const nextPage = Math.floor(((page - 1) * pageSize) / nextSize) + 1;
    if (nextPage > 1) params.set("page", String(nextPage));
    else params.delete("page");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function toggleExpanded(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const hasFilters = AUDIT_FILTER_KEYS.some(
    (key) => searchParams.getAll(key).length > 0,
  );
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // The export reads the same params minus paging, so it downloads exactly what's filtered.
  const exportParams = new URLSearchParams(searchParams.toString());
  exportParams.delete("page");
  exportParams.delete("pageSize");
  const exportHref = `/api/reports/audit-log${exportParams.size ? `?${exportParams.toString()}` : ""}`;

  const actionOptions = AUDIT_RECORD_TYPES.flatMap((type) =>
    options.actions
      .filter((a) => a.recordType === type)
      .map((a) => ({
        value: `${type}:${a.actionType}`,
        label: eventLabel(type, a.actionType),
        group: RECORD_TYPE_LABELS[type],
      }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
          <p className="text-muted-foreground text-sm">
            {total} event{total === 1 ? "" : "s"}
            {hasFilters ? " match" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RefreshButton />
          <DownloadButton
            href={exportHref}
            variant="outline"
            disabled={total === 0}
          >
            Export
          </DownloadButton>
        </div>
      </div>

      {/* Counted under every filter but the event filter, so each chip shows what it would give. */}
      <div
        role="group"
        aria-label="Summary and quick filters"
        className="flex flex-wrap items-center gap-2"
      >
        <FilterChip
          label="All events"
          count={summary.total}
          pressed={selectedActions.length === 0}
          onClick={() => setMulti("action", [])}
        />
        <FilterChip
          label="Failed sign-ins"
          count={summary.failedSignIns}
          variant="danger"
          pressed={isExactly(selectedActions, FAILED_SIGN_IN_ACTIONS)}
          onClick={() => toggleActions(FAILED_SIGN_IN_ACTIONS)}
        />
        <FilterChip
          label="Deletions"
          count={summary.deletions}
          variant="warning"
          pressed={isExactly(selectedActions, DELETION_ACTIONS)}
          onClick={() => toggleActions(DELETION_ACTIONS)}
        />
        <span className="text-muted-foreground px-1 text-sm">
          by{" "}
          <span className="text-foreground font-medium tabular-nums">
            {summary.people}
          </span>{" "}
          {summary.people === 1 ? "person" : "people"}
        </span>
      </div>

      <div className="flex flex-col gap-3">
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <MagnifyingGlassIcon
              weight="bold"
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by asset or accessory tag, name, email, value, note or person…"
              aria-label="Search the audit log"
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <MultiSelectFilter
            label="Record"
            options={AUDIT_RECORD_TYPES.map((t) => ({
              value: t,
              label: RECORD_TYPE_LABELS[t],
            }))}
            selected={searchParams.getAll("type")}
            onChange={(v) => setMulti("type", v)}
          />
          <MultiSelectFilter
            label="Event"
            options={actionOptions}
            selected={selectedActions}
            onChange={(v) => setMulti("action", v)}
          />
          <MultiSelectFilter
            label="Performed by"
            options={options.people.map((p) => ({
              value: p.id,
              label: p.name,
            }))}
            selected={searchParams.getAll("by")}
            onChange={(v) => setMulti("by", v)}
          />
          <div className="flex items-center gap-2">
            <DatePicker
              aria-label="From"
              placeholder="From"
              value={from}
              max={to || undefined}
              onChange={(v) => setSingle("from", v || null)}
              className="h-9 w-40"
            />
            <span aria-hidden="true" className="text-muted-foreground text-sm">
              –
            </span>
            <DatePicker
              aria-label="To"
              placeholder="To"
              value={to}
              min={from || undefined}
              onChange={(v) => setSingle("to", v || null)}
              className="h-9 w-40"
            />
          </div>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="gap-1"
            >
              <XIcon weight="bold" className="h-3.5 w-3.5" />
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {events.length === 0 ? (
        <EmptyState
          icon={ClockCounterClockwiseIcon}
          title="No events found"
          description={
            hasFilters
              ? "Try adjusting or clearing your filters."
              : "Changes to assets, accessories, users and Settings, and every sign-in, are listed here as they happen."
          }
        />
      ) : (
        <>
          <div
            className={cn(
              "transition-opacity",
              router.isPending && "pointer-events-none opacity-60",
            )}
          >
            {/* Phones get cards: six columns plus an expanded row don't fit a narrow screen. */}
            <ul className="flex flex-col gap-2 md:hidden">
              {events.map((event) => (
                <li
                  key={event.key}
                  className="border-border bg-card rounded-xl border p-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <EventCell event={event} />
                    <ExpandButton
                      event={event}
                      open={expanded.has(event.key)}
                      onToggle={() => toggleExpanded(event.key)}
                    />
                  </div>
                  <div className="mt-2 flex flex-col gap-1 text-sm">
                    <RecordCell event={event} />
                    <ChangeSummary event={event} />
                    <p className="text-muted-foreground text-xs">
                      <ActorName event={event} /> ·{" "}
                      {formatDateTime(event.performedAt)}
                    </p>
                  </div>
                  {expanded.has(event.key) && (
                    <EventDetails
                      event={event}
                      className="border-border mt-3 border-t pt-3"
                    />
                  )}
                </li>
              ))}
            </ul>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>Record</TableHead>
                    <TableHead>Change</TableHead>
                    <TableHead>Performed by</TableHead>
                    <TableHead className="w-12">
                      <span className="sr-only">Details</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.map((event) => {
                    const open = expanded.has(event.key);
                    return (
                      <React.Fragment key={event.key}>
                        <TableRow className={cn(open && "border-b-0")}>
                          <TableCell className="text-muted-foreground align-top text-xs whitespace-nowrap">
                            {formatDateTime(event.performedAt)}
                          </TableCell>
                          <TableCell className="align-top">
                            <EventCell event={event} />
                          </TableCell>
                          <TableCell className="max-w-56 align-top">
                            <RecordCell event={event} />
                          </TableCell>
                          <TableCell className="max-w-80 align-top">
                            <ChangeSummary event={event} />
                          </TableCell>
                          <TableCell className="align-top whitespace-nowrap">
                            <ActorName event={event} />
                          </TableCell>
                          <TableCell className="align-top">
                            <ExpandButton
                              event={event}
                              open={open}
                              onToggle={() => toggleExpanded(event.key)}
                            />
                          </TableCell>
                        </TableRow>
                        {open && (
                          <TableRow className="bg-muted/30 hover:bg-muted/30">
                            <TableCell colSpan={6} className="py-3">
                              <EventDetails event={event} />
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-4">
              <p className="text-muted-foreground text-sm whitespace-nowrap">
                Showing {(page - 1) * pageSize + 1}–
                {Math.min(page * pageSize, total)} of {total}
              </p>
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="text-muted-foreground text-sm whitespace-nowrap"
                >
                  Rows per page
                </span>
                <Select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(e) => changePageSize(Number(e.target.value))}
                  side="top"
                  disabled={router.isPending}
                  className="h-9 w-20"
                >
                  {AUDIT_PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="ml-auto flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const linkClass = "text-primary hover:underline";

function eventVariant(event: AuditEvent) {
  if (event.actionType === "sign_in_failed" || event.actionType === "deleted")
    return "danger" as const;
  if (event.actionType === "disposed" || event.actionType === "deactivated")
    return "warning" as const;
  return "neutral" as const;
}

function EventCell({ event }: { event: AuditEvent }) {
  return (
    <div className="flex flex-col gap-1">
      <Badge variant={eventVariant(event)}>
        {eventLabel(event.recordType, event.actionType)}
      </Badge>
      <span className="text-muted-foreground text-xs">
        {RECORD_TYPE_LABELS[event.recordType]}
      </span>
    </div>
  );
}

/** Where the record is managed, or null when it has no page of its own (a sign-in, a deleted
 * asset or accessory). */
function recordHref(event: AuditEvent): string | null {
  switch (event.recordType) {
    case "asset":
      return event.entityDeleted ? null : `/assets/${event.entityId}?tab=audit`;
    case "accessory":
      return event.entityDeleted ? null : `/accessories/${event.entityId}`;
    case "user":
    case "settings":
      return event.entityType
        ? (SETTINGS_ENTITIES[event.entityType]?.href ?? null)
        : null;
    default:
      return null;
  }
}

function RecordCell({ event }: { event: AuditEvent }) {
  const href = recordHref(event);
  if (event.recordType === "asset" || event.recordType === "accessory") {
    const tag = (
      <span className="font-mono text-xs font-medium">{event.entityRef}</span>
    );
    return (
      <div className="flex min-w-0 flex-col">
        {href ? (
          <Link href={href} className={cn(linkClass, "w-fit")}>
            {tag}
          </Link>
        ) : (
          tag
        )}
        <span className="text-muted-foreground truncate text-xs">
          {event.entityLabel}
        </span>
        {event.entityDeleted && (
          <Badge variant="neutral" className="mt-1">
            {event.recordType === "asset" ? "Asset" : "Accessory"} deleted
          </Badge>
        )}
      </div>
    );
  }
  if (event.recordType === "sign_in") {
    return <span className="break-all">{event.entityLabel ?? "Unknown"}</span>;
  }
  const kind = event.entityType
    ? (SETTINGS_ENTITIES[event.entityType]?.label ?? event.entityType)
    : null;
  return (
    <div className="flex min-w-0 flex-col">
      <span className="truncate">{event.entityLabel ?? "Unnamed"}</span>
      {kind && event.recordType === "settings" && (
        <span className="text-muted-foreground text-xs">{kind}</span>
      )}
    </div>
  );
}

/** A field change as "field: old → new", or the row's one-line gist. */
function ChangeSummary({ event }: { event: AuditEvent }) {
  const snapshot =
    snapshotFields(event.newValue) ?? snapshotFields(event.oldValue);
  if (snapshot) {
    return (
      <span className="text-muted-foreground text-xs">
        {snapshot.length} detail{snapshot.length === 1 ? "" : "s"} recorded
      </span>
    );
  }
  if (event.recordType === "accessory" && event.relatedAssetTag) {
    const tag = (
      <span className="font-mono text-xs">{event.relatedAssetTag}</span>
    );
    return (
      <span className="text-sm">
        Asset{" "}
        {event.relatedAssetId ? (
          <Link
            href={`/assets/${event.relatedAssetId}?tab=accessories`}
            className={linkClass}
          >
            {tag}
          </Link>
        ) : (
          tag
        )}
      </span>
    );
  }
  // Display snapshots rather than ids (lib/db/assetAccessories.ts, lib/db/issueForms.ts).
  if (event.fieldName === "accessory" || event.fieldName === "issue_form") {
    const text =
      event.oldValue && event.newValue
        ? `${event.oldValue} → ${event.newValue}`
        : (event.newValue ?? event.oldValue);
    return <span className="text-sm break-words">{text}</span>;
  }
  if (event.fieldName === "notes") {
    return <span className="text-sm">Notes changed</span>;
  }
  if (event.fieldName) {
    return (
      <span className="text-sm break-words">
        <span className="text-muted-foreground">
          {auditFieldName(event.fieldName)}:
        </span>{" "}
        <span className="line-through decoration-1 opacity-70">
          {formatAuditValue(event.fieldName, event.oldValue)}
        </span>{" "}
        → {formatAuditValue(event.fieldName, event.newValue)}
      </span>
    );
  }
  if (event.note) {
    return (
      <span className="text-muted-foreground line-clamp-2 text-sm break-words">
        {event.note}
      </span>
    );
  }
  return <span className="text-muted-foreground text-sm">—</span>;
}

function ActorName({ event }: { event: AuditEvent }) {
  if (NO_ACTOR_ACTIONS.includes(event.actionType)) {
    return (
      <span className="text-muted-foreground">
        {noActorLabel(event.actionType)}
      </span>
    );
  }
  return event.performedByName ? (
    <>{event.performedByName}</>
  ) : (
    <span className="text-muted-foreground">Unknown</span>
  );
}

function ExpandButton({
  event,
  open,
  onToggle,
}: {
  event: AuditEvent;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-expanded={open}
      onClick={onToggle}
      className="shrink-0"
    >
      <CaretDownIcon
        weight="bold"
        className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
      />
      <span className="sr-only">
        {open ? "Hide" : "Show"} details of{" "}
        {eventLabel(event.recordType, event.actionType)}
      </span>
    </Button>
  );
}

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm break-words whitespace-pre-wrap">{children}</dd>
    </div>
  );
}

function EventDetails({
  event,
  className,
}: {
  event: AuditEvent;
  className?: string;
}) {
  const href = recordHref(event);
  const created = snapshotFields(event.newValue);
  const deleted = snapshotFields(event.oldValue);
  const plainChange =
    event.fieldName &&
    !created &&
    !deleted &&
    event.fieldName !== "accessory" &&
    event.fieldName !== "issue_form";
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Detail label="When">{formatDateTime(event.performedAt)}</Detail>
        <Detail label="Performed by">
          <ActorName event={event} />
        </Detail>
        {plainChange && (
          <>
            <Detail label={`Before (${auditFieldName(event.fieldName!)})`}>
              {formatAuditValue(event.fieldName, event.oldValue)}
            </Detail>
            <Detail label={`After (${auditFieldName(event.fieldName!)})`}>
              {formatAuditValue(event.fieldName, event.newValue)}
            </Detail>
          </>
        )}
        {event.note && <Detail label="Note">{event.note}</Detail>}
        {event.ipAddress && (
          <Detail label="IP address">
            <span className="font-mono text-xs">{event.ipAddress}</span>
          </Detail>
        )}
      </dl>
      {(created ?? deleted) && (
        <div className="flex flex-col gap-2">
          <p className="text-muted-foreground text-xs font-medium">
            {created ? "Created with" : "Details when deleted"}
          </p>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(created ?? deleted)!.map((f) => (
              <Detail
                key={f.field}
                label={f.label.charAt(0).toUpperCase() + f.label.slice(1)}
              >
                {f.value}
              </Detail>
            ))}
          </dl>
        </div>
      )}
      {href && (
        <Link href={href} className={cn(linkClass, "w-fit text-sm")}>
          {event.recordType === "asset"
            ? "Open the asset's audit log"
            : event.recordType === "accessory"
              ? "Open the accessory"
              : `Go to ${event.recordType === "user" ? "Users" : (SETTINGS_ENTITIES[event.entityType ?? ""]?.label ?? "Settings")} in Settings`}
        </Link>
      )}
    </div>
  );
}

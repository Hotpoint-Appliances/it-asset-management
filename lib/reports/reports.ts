import { auditFieldName } from "@/lib/auditFieldName";
import { acquisitionLabel } from "@/lib/acquisition";
import type { AssetRequester } from "@/lib/db/assets";
import {
  listAssetRegister,
  listAuditForExport,
  listDisposalRegister,
  listDepreciableAssets,
  type ExportFilters,
  type AuditExportFilters,
} from "@/lib/db/reports";
import { listIssueForms } from "@/lib/db/issueForms";
import { listAuditEvents } from "@/lib/db/auditRegister";
import type { AuditLogFilters } from "@/lib/audit/register";
import {
  NO_ACTOR_ACTIONS,
  RECORD_TYPE_LABELS,
  SETTINGS_ENTITIES,
  eventLabel,
  formatAuditValue,
  noActorLabel,
  snapshotFields,
} from "@/lib/audit/events";
import {
  listAccessoryFilterOptions,
  listAccessoryRegister,
} from "@/lib/db/accessories";
import { listAccessoryTypes } from "@/lib/db/accessoryTypes";
import { isLowStock } from "@/lib/accessories/stock";
import type { AccessoryFilters } from "@/lib/accessories/register";
import { ISSUE_FORM_STATUS_LABELS } from "@/lib/issueForms/rules";
import type { IssueFormFilters } from "@/lib/issueForms/register";
import { computeStraightLine } from "./depreciation";
import {
  addSheet,
  createWorkbook,
  dateCell,
  dateTimeCell,
  lookupCell,
  todayIso,
  KES_FORMAT,
  DATE_FORMAT,
  DATETIME_FORMAT,
} from "./workbook";

/** One builder per report (phase-6): each runs its scoped export query and returns a finished
 * workbook, leaving the HTTP concerns (auth, params, Content-Disposition) to the route handler. */

function scopeLine(requester: AssetRequester): string {
  return requester.roleName === "viewer"
    ? "Scope: your department only"
    : "Scope: all departments";
}

export async function buildAssetRegisterWorkbook(
  filters: ExportFilters,
  requester: AssetRequester,
) {
  const rows = await listAssetRegister(filters, requester);
  const workbook = createWorkbook();
  addSheet(
    workbook,
    "Asset register",
    [
      { header: "Asset tag", key: "assetTag", width: 16 },
      { header: "Name", key: "name", width: 30 },
      { header: "Category", key: "categoryName", width: 20 },
      { header: "Model", key: "modelNumber", width: 18 },
      { header: "Serial number", key: "serialNumber", width: 20 },
      { header: "RAM", key: "ramName", width: 10 },
      { header: "Storage", key: "storageName", width: 13 },
      { header: "Processor", key: "processorName", width: 15 },
      { header: "Operating system", key: "osName", width: 17 },
      { header: "Other details", key: "specifications", width: 30 },
      { header: "Location", key: "locationName", width: 22 },
      { header: "Department", key: "departmentName", width: 20 },
      { header: "Owner", key: "ownerName", width: 22 },
      { header: "Owner email", key: "ownerEmail", width: 26 },
      { header: "Staff number", key: "staffNumber", width: 14 },
      {
        header: "Date assigned",
        key: "dateAssigned",
        width: 14,
        numFmt: DATE_FORMAT,
      },
      { header: "Condition", key: "conditionName", width: 12 },
      { header: "Status", key: "statusName", width: 12 },
      { header: "Acquired as", key: "acquisitionType", width: 13 },
      { header: "Vendor", key: "vendorName", width: 20 },
      { header: "Invoice number", key: "invoiceNumber", width: 18 },
      {
        header: "Purchase date",
        key: "purchaseDate",
        width: 14,
        numFmt: DATE_FORMAT,
      },
      {
        header: "Purchase cost",
        key: "purchaseCost",
        width: 16,
        numFmt: KES_FORMAT,
      },
      {
        header: "Warranty expiry",
        key: "warrantyExpiry",
        width: 15,
        numFmt: DATE_FORMAT,
      },
      { header: "Depreciation method", key: "depreciationMethod", width: 18 },
      { header: "Useful life (months)", key: "usefulLifeMonths", width: 18 },
      {
        header: "Salvage value",
        key: "salvageValue",
        width: 16,
        numFmt: KES_FORMAT,
      },
      { header: "Accessories", key: "accessories", width: 32 },
      { header: "Notes", key: "notes", width: 36 },
      { header: "Created by", key: "createdByName", width: 20 },
      {
        header: "Created",
        key: "createdAt",
        width: 18,
        numFmt: DATETIME_FORMAT,
      },
    ],
    rows.map((r) => ({
      ...r,
      conditionName: lookupCell(r.conditionName),
      statusName: lookupCell(r.statusName),
      depreciationMethod: lookupCell(r.depreciationMethod),
      purchaseDate: dateCell(r.purchaseDate),
      warrantyExpiry: dateCell(r.warrantyExpiry),
      dateAssigned: dateCell(r.dateAssigned),
      createdAt: dateTimeCell(r.createdAt),
    })),
    [
      "Asset register",
      `Generated ${todayIso()} · ${rows.length} asset${rows.length === 1 ? "" : "s"} · ${scopeLine(requester)}`,
    ],
  );
  return workbook;
}

/** An audit row's old/new value as the UI reads it: status names "in repair", "New". */
function auditValueCell(fieldName: string | null, value: string | null) {
  if (fieldName === "status_id") return lookupCell(value);
  if (fieldName === "acquisition_type") return acquisitionLabel(value);
  return value;
}

/** An admin audit log value cell: a frozen created/deleted record reads "field: value; …". */
function auditLogValueCell(fieldName: string | null, value: string | null) {
  const snapshot = snapshotFields(value);
  if (snapshot) return snapshot.map((f) => `${f.label}: ${f.value}`).join("; ");
  if (value == null) return null;
  return fieldName ? formatAuditValue(fieldName, value) : value;
}

/** The admin audit log page's export (/audit-log): every match of its filters across the asset,
 * accessory and system logs, unscoped. */
export async function buildAuditLogWorkbook(filters: AuditLogFilters) {
  const rows = await listAuditEvents(filters, null);
  const workbook = createWorkbook();
  const range =
    filters.from || filters.to
      ? `${filters.from ?? "start"} to ${filters.to ?? "today"}`
      : "all dates";
  const filtered =
    filters.recordTypes.length ||
    filters.actions.length ||
    filters.performedBy.length ||
    filters.search;
  addSheet(
    workbook,
    "Audit log",
    [
      {
        header: "When",
        key: "performedAt",
        width: 18,
        numFmt: DATETIME_FORMAT,
      },
      { header: "Record type", key: "recordType", width: 14 },
      { header: "Event", key: "event", width: 24 },
      { header: "Record", key: "record", width: 22 },
      { header: "Name", key: "name", width: 28 },
      { header: "Field", key: "field", width: 18 },
      { header: "Old value", key: "oldValue", width: 30 },
      { header: "New value", key: "newValue", width: 30 },
      { header: "Note", key: "note", width: 36 },
      { header: "Performed by", key: "performedBy", width: 22 },
      { header: "IP address", key: "ipAddress", width: 16 },
    ],
    rows.map((r) => ({
      performedAt: dateTimeCell(r.performedAt),
      recordType: RECORD_TYPE_LABELS[r.recordType],
      event: eventLabel(r.recordType, r.actionType),
      record:
        r.entityRef ??
        (r.entityType
          ? (SETTINGS_ENTITIES[r.entityType]?.label ?? null)
          : null),
      name: r.recordType === "sign_in" ? null : r.entityLabel,
      field: r.fieldName ? auditFieldName(r.fieldName) : null,
      oldValue: auditLogValueCell(r.fieldName, r.oldValue),
      newValue: auditLogValueCell(r.fieldName, r.newValue),
      note:
        r.recordType === "accessory" && r.relatedAssetTag
          ? [`Asset ${r.relatedAssetTag}`, r.note].filter(Boolean).join(" · ")
          : r.note,
      performedBy: NO_ACTOR_ACTIONS.includes(r.actionType)
        ? noActorLabel(r.actionType)
        : r.performedByName,
      ipAddress: r.ipAddress,
    })),
    [
      "Audit log",
      `Generated ${todayIso()} · ${rows.length} event${rows.length === 1 ? "" : "s"} · ${range} · ${filtered ? "filtered as on screen" : "every record type"}`,
    ],
  );
  return workbook;
}

export async function buildAuditTrailWorkbook(
  filters: AuditExportFilters,
  requester: AssetRequester,
) {
  const rows = await listAuditForExport(filters, requester);
  const workbook = createWorkbook();
  const range =
    filters.from || filters.to
      ? `${filters.from ?? "start"} to ${filters.to ?? "today"}`
      : "all dates";
  addSheet(
    workbook,
    "Audit trail",
    [
      {
        header: "When",
        key: "performedAt",
        width: 18,
        numFmt: DATETIME_FORMAT,
      },
      { header: "Asset tag", key: "assetTag", width: 16 },
      { header: "Asset", key: "assetName", width: 28 },
      { header: "Action", key: "actionType", width: 18 },
      { header: "Field", key: "fieldName", width: 18 },
      { header: "Old value", key: "oldValue", width: 26 },
      { header: "New value", key: "newValue", width: 26 },
      { header: "Note", key: "note", width: 36 },
      { header: "Performed by", key: "performedByName", width: 22 },
    ],
    rows.map((r) => ({
      ...r,
      performedAt: dateTimeCell(r.performedAt),
      actionType: lookupCell(r.actionType),
      fieldName: r.fieldName ? auditFieldName(r.fieldName) : null,
      // status names in old/new values read like the UI ("in repair")
      oldValue: auditValueCell(r.fieldName, r.oldValue),
      newValue: auditValueCell(r.fieldName, r.newValue),
    })),
    [
      "Audit trail",
      `Generated ${todayIso()} · ${rows.length} event${rows.length === 1 ? "" : "s"} · ${filters.assetId ? "single asset" : "all assets"} · ${range} · ${scopeLine(requester)}`,
    ],
  );
  return workbook;
}

export async function buildDisposalRegisterWorkbook(requester: AssetRequester) {
  const rows = await listDisposalRegister(requester);
  const workbook = createWorkbook();
  addSheet(
    workbook,
    "Disposal register",
    [
      { header: "Asset tag", key: "assetTag", width: 16 },
      { header: "Name", key: "name", width: 30 },
      { header: "Category", key: "categoryName", width: 20 },
      { header: "Department", key: "departmentName", width: 20 },
      { header: "Location", key: "locationName", width: 22 },
      {
        header: "Purchase date",
        key: "purchaseDate",
        width: 14,
        numFmt: DATE_FORMAT,
      },
      {
        header: "Purchase cost",
        key: "purchaseCost",
        width: 16,
        numFmt: KES_FORMAT,
      },
      {
        header: "Disposal date",
        key: "disposalDate",
        width: 14,
        numFmt: DATE_FORMAT,
      },
      { header: "Method", key: "disposalMethod", width: 12 },
      {
        header: "Disposal value",
        key: "disposalValue",
        width: 16,
        numFmt: KES_FORMAT,
      },
      { header: "Approved by", key: "approvedByName", width: 22 },
      { header: "Notes", key: "notes", width: 36 },
      { header: "Document on file", key: "hasAttachment", width: 16 },
    ],
    rows.map((r) => ({
      ...r,
      purchaseDate: dateCell(r.purchaseDate),
      disposalDate: dateCell(r.disposalDate),
      disposalMethod: lookupCell(r.disposalMethod),
      hasAttachment: r.hasAttachment ? "Yes" : "No",
    })),
    [
      "Disposal register",
      `Generated ${todayIso()} · ${rows.length} disposal${rows.length === 1 ? "" : "s"} · ${scopeLine(requester)}`,
    ],
  );
  return workbook;
}

export async function buildDepreciationWorkbook(requester: AssetRequester) {
  const asOf = todayIso();
  const rows = await listDepreciableAssets(requester);
  const workbook = createWorkbook();
  addSheet(
    workbook,
    "Depreciation summary",
    [
      { header: "Asset tag", key: "assetTag", width: 16 },
      { header: "Name", key: "name", width: 30 },
      { header: "Category", key: "categoryName", width: 20 },
      { header: "Department", key: "departmentName", width: 20 },
      { header: "Status", key: "statusName", width: 12 },
      {
        header: "Purchase date",
        key: "purchaseDate",
        width: 14,
        numFmt: DATE_FORMAT,
      },
      {
        header: "Purchase cost",
        key: "purchaseCost",
        width: 16,
        numFmt: KES_FORMAT,
      },
      {
        header: "Salvage value",
        key: "salvageValue",
        width: 16,
        numFmt: KES_FORMAT,
      },
      { header: "Useful life (months)", key: "usefulLifeMonths", width: 18 },
      { header: "Months elapsed", key: "monthsElapsed", width: 15 },
      {
        header: "Accumulated depreciation",
        key: "accumulated",
        width: 24,
        numFmt: KES_FORMAT,
      },
      {
        header: "Current book value",
        key: "bookValue",
        width: 20,
        numFmt: KES_FORMAT,
      },
      { header: "Note", key: "note", width: 40 },
    ],
    rows.map((r) => {
      const result = computeStraightLine(r, asOf);
      const computed = result.kind === "computed" ? result : null;
      return {
        ...r,
        statusName: lookupCell(r.statusName),
        purchaseDate: dateCell(r.purchaseDate),
        monthsElapsed: computed?.monthsElapsed ?? "n/a",
        accumulated: computed?.accumulatedDepreciation ?? "n/a",
        bookValue: computed?.bookValue ?? "n/a",
        note: result.kind === "not_computed" ? result.reason : null,
      };
    }),
    [
      "Depreciation summary",
      `As of ${asOf} · straight-line method · book value floored at salvage value · disposed assets excluded · ${scopeLine(requester)}`,
    ],
  );
  return workbook;
}

/** The issue-form register (/issue-forms) as on screen: same filters and sort, every page. */
export async function buildIssueFormRegisterWorkbook(
  filters: IssueFormFilters,
) {
  const { items } = await listIssueForms(filters, null);
  const active = [
    filters.statuses.length &&
      `Status: ${filters.statuses.map((s) => ISSUE_FORM_STATUS_LABELS[s]).join(", ")}`,
    filters.emailFailed && "Email failed",
    filters.departments.length &&
      `Department: ${filters.departments.join(", ")}`,
    filters.locations.length && `Location: ${filters.locations.join(", ")}`,
    filters.approvers.length && `Approver: ${filters.approvers.join(", ")}`,
    filters.issuedBy.length && `Issued by: ${filters.issuedBy.length} selected`,
    (filters.from || filters.to) &&
      `Issued ${filters.from ?? "…"} to ${filters.to ?? "…"}`,
    filters.search && `Search: "${filters.search}"`,
  ].filter(Boolean);
  const workbook = createWorkbook();
  addSheet(
    workbook,
    "Issue forms",
    [
      { header: "Form no.", key: "formNumber", width: 13 },
      { header: "Status", key: "status", width: 14 },
      {
        header: "Issue date",
        key: "issueDate",
        width: 13,
        numFmt: DATE_FORMAT,
      },
      { header: "Asset tag", key: "financeAssetNo", width: 18 },
      { header: "Asset name", key: "assetName", width: 28 },
      { header: "Asset deleted", key: "assetDeleted", width: 13 },
      { header: "Equipment type", key: "equipmentType", width: 18 },
      { header: "Make", key: "make", width: 14 },
      { header: "Model", key: "model", width: 22 },
      { header: "Serial number", key: "serialNumber", width: 20 },
      { header: "Issued to", key: "issuedToName", width: 22 },
      { header: "Recipient email", key: "recipientEmail", width: 28 },
      { header: "Payroll no.", key: "payrollNumber", width: 13 },
      { header: "Department", key: "department", width: 20 },
      { header: "Location", key: "location", width: 18 },
      { header: "Condition", key: "physicalCondition", width: 14 },
      { header: "Approved by", key: "approvedByName", width: 22 },
      { header: "Issued by", key: "createdByName", width: 22 },
      { header: "Email", key: "emailStatus", width: 10 },
      {
        header: "Acknowledged",
        key: "acknowledgedAt",
        width: 18,
        numFmt: DATETIME_FORMAT,
      },
      { header: "Signed as", key: "acknowledgedName", width: 22 },
      { header: "User comments", key: "userComments", width: 30 },
      { header: "Dispute reason", key: "disputeReason", width: 30 },
      { header: "Voided", key: "voidedAt", width: 18, numFmt: DATETIME_FORMAT },
      { header: "Void reason", key: "voidReason", width: 30 },
      { header: "Re-issue reason", key: "reissueReason", width: 24 },
      { header: "Remarks", key: "remarks", width: 30 },
    ],
    items.map((f) => ({
      ...f,
      status: ISSUE_FORM_STATUS_LABELS[f.status],
      issueDate: dateCell(f.issueDate),
      assetDeleted: f.assetDeleted ? "Yes" : "No",
      emailStatus: lookupCell(f.emailStatus),
      acknowledgedAt: dateTimeCell(f.acknowledgedAt),
      voidedAt: dateTimeCell(f.voidedAt),
    })),
    [
      "Equipment issue forms",
      `Generated ${todayIso()} · ${items.length} form${items.length === 1 ? "" : "s"}${active.length ? ` · ${active.join(" · ")}` : ""}`,
    ],
  );
  return workbook;
}

/** The accessories register: every item matching the /accessories filters (the list's Export,
 * or all of them from Reports), plus a "Stock by type" sheet across the whole catalog. */
export async function buildAccessoryRegisterWorkbook(
  filters: AccessoryFilters,
) {
  const [items, types, options] = await Promise.all([
    listAccessoryRegister(filters),
    listAccessoryTypes(),
    listAccessoryFilterOptions(),
  ]);
  const names = (
    list: { id: number; name: string }[],
    ids: number[],
    lookupName = false,
  ) =>
    list
      .filter((o) => ids.includes(o.id))
      .map((o) => (lookupName ? lookupCell(o.name) : o.name))
      .join(", ");
  const active = [
    filters.availability === "in_stock" && "In stock",
    filters.availability === "attached" && "On an asset",
    filters.typeIds.length && `Type: ${names(options.types, filters.typeIds)}`,
    filters.statusIds.length &&
      `Status: ${names(options.statuses, filters.statusIds, true)}`,
    filters.conditionIds.length &&
      `Condition: ${names(options.conditions, filters.conditionIds, true)}`,
    filters.vendorIds.length &&
      `Vendor: ${names(options.vendors, filters.vendorIds)}`,
    filters.search && `Search: "${filters.search}"`,
  ].filter(Boolean);

  const workbook = createWorkbook();
  addSheet(
    workbook,
    "Accessories",
    [
      { header: "Tag", key: "tag", width: 13 },
      { header: "Type", key: "typeName", width: 20 },
      { header: "Serial number", key: "serialNumber", width: 20 },
      { header: "Status", key: "statusName", width: 12 },
      { header: "Condition", key: "conditionName", width: 12 },
      { header: "In stock", key: "inStock", width: 10 },
      { header: "Asset tag", key: "assetTag", width: 18 },
      { header: "Asset name", key: "assetName", width: 26 },
      {
        header: "Added to asset",
        key: "attachedAt",
        width: 18,
        numFmt: DATETIME_FORMAT,
      },
      { header: "Vendor", key: "vendorName", width: 20 },
      { header: "Invoice number", key: "invoiceNumber", width: 18 },
      {
        header: "Purchase date",
        key: "purchaseDate",
        width: 14,
        numFmt: DATE_FORMAT,
      },
      {
        header: "Unit cost",
        key: "purchaseCost",
        width: 16,
        numFmt: KES_FORMAT,
      },
      {
        header: "Warranty expiry",
        key: "warrantyExpiry",
        width: 15,
        numFmt: DATE_FORMAT,
      },
      { header: "Notes", key: "notes", width: 32 },
      { header: "Received by", key: "createdByName", width: 20 },
      {
        header: "Received",
        key: "createdAt",
        width: 18,
        numFmt: DATETIME_FORMAT,
      },
    ],
    items.map((i) => ({
      ...i,
      statusName: lookupCell(i.statusName),
      conditionName: lookupCell(i.conditionName),
      inStock: i.inStock ? "Yes" : "No",
      attachedAt: dateTimeCell(i.attachedAt),
      purchaseDate: dateCell(i.purchaseDate),
      warrantyExpiry: dateCell(i.warrantyExpiry),
      createdAt: dateTimeCell(i.createdAt),
    })),
    [
      "Accessories register",
      `Generated ${todayIso()} · ${items.length} item${items.length === 1 ? "" : "s"}${active.length ? ` · ${active.join(" · ")}` : ""}`,
    ],
  );
  addSheet(
    workbook,
    "Stock by type",
    [
      { header: "Type", key: "name", width: 22 },
      { header: "Active", key: "active", width: 9 },
      { header: "In stock", key: "inStock", width: 10 },
      { header: "On an asset", key: "attached", width: 12 },
      { header: "Reorder level", key: "reorderLevel", width: 14 },
      { header: "Low", key: "low", width: 8 },
    ],
    types.map((t) => ({
      name: t.name,
      active: t.isActive ? "Yes" : "Retired",
      inStock: t.inStock,
      attached: t.attached,
      reorderLevel: t.reorderLevel,
      low: t.isActive && isLowStock(t) ? "Low" : null,
    })),
    [
      "Stock by type",
      `Generated ${todayIso()} · every type, whatever the filters · In stock: in storage, not on an asset and not in bad or worse condition`,
    ],
  );
  return workbook;
}

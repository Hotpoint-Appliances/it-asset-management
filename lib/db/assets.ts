import { cache } from "react";
import { query, withTransaction } from "./query";
import type { PoolClient } from "pg";
import { toIsoString, toDateOnlyString } from "./dates";
import type { PageResult } from "./departments";
import type {
  Asset,
  AssetWithRelations,
  AssetListItem,
  AssetInput,
  AssetFilters,
} from "@/types/asset";
import type { RoleName } from "@/lib/auth/session";
import type { AssetSort } from "@/lib/assetSort";
import type { AssetAccessoryInput } from "@/types/accessory";
import {
  returnAccessoriesInHand,
  syncAssetAccessories,
  type AccessoryChange,
} from "./assetAccessories";
import { findExistingSerialNumbers } from "./assetImport";
import { voidIssueFormAfterAssetChange, voidOpenIssueForm } from "./issueForms";
import {
  SPEC_KINDS,
  SPEC_KIND_COLUMN,
  SPEC_KIND_LABEL,
  type SpecKind,
} from "@/lib/specifications";

export interface AssetRow {
  id: string;
  asset_tag: string;
  name: string;
  category_id: number;
  model_number: string | null;
  serial_number: string;
  location_id: number;
  department_id: number;
  image_path: string | null;
  assigned_user_id: string | null;
  owner_name: string | null;
  owner_email: string | null;
  staff_number: string | null;
  date_assigned: Date | string | null;
  ram_option_id: number | null;
  storage_option_id: number | null;
  processor_option_id: number | null;
  os_option_id: number | null;
  specifications: string | null;
  condition_id: number;
  status_id: number;
  acquisition_type: Asset["acquisitionType"];
  vendor_id: number | null;
  invoice_number: string | null;
  // pg parses date/timestamptz columns into Date objects at runtime; see lib/db/dates.ts
  purchase_date: Date | string | null;
  purchase_cost: string | null;
  warranty_expiry: Date | string | null;
  depreciation_method: Asset["depreciationMethod"];
  useful_life_months: number | null;
  salvage_value: string | null;
  notes: string | null;
  created_by: string;
  created_at: Date | string;
  updated_at: Date | string;
}

/** Exported for reuse by lib/db/disposals.ts, which updates `assets` inside its own transaction
 * (alongside `asset_disposals`/`asset_audit_log`) and needs the same row -> Asset mapping. */
export function mapAsset(row: AssetRow): Asset {
  return {
    id: row.id,
    assetTag: row.asset_tag,
    name: row.name,
    categoryId: row.category_id,
    modelNumber: row.model_number,
    serialNumber: row.serial_number,
    locationId: row.location_id,
    departmentId: row.department_id,
    imagePath: row.image_path,
    assignedUserId: row.assigned_user_id,
    ownerName: row.owner_name,
    ownerEmail: row.owner_email,
    staffNumber: row.staff_number,
    dateAssigned: toDateOnlyString(row.date_assigned),
    ramOptionId: row.ram_option_id,
    storageOptionId: row.storage_option_id,
    processorOptionId: row.processor_option_id,
    osOptionId: row.os_option_id,
    specifications: row.specifications,
    conditionId: row.condition_id,
    statusId: row.status_id,
    acquisitionType: row.acquisition_type,
    vendorId: row.vendor_id,
    invoiceNumber: row.invoice_number,
    purchaseDate: toDateOnlyString(row.purchase_date),
    purchaseCost: row.purchase_cost != null ? Number(row.purchase_cost) : null,
    warrantyExpiry: toDateOnlyString(row.warranty_expiry),
    depreciationMethod: row.depreciation_method,
    usefulLifeMonths: row.useful_life_months,
    salvageValue: row.salvage_value != null ? Number(row.salvage_value) : null,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: toIsoString(row.created_at)!,
    updatedAt: toIsoString(row.updated_at)!,
  };
}

export const SELECT_COLUMNS = `id, asset_tag, name, category_id, model_number, serial_number,
  location_id, department_id, image_path, assigned_user_id, owner_name, owner_email,
  condition_id, status_id, vendor_id, invoice_number, purchase_date, purchase_cost, warranty_expiry,
  depreciation_method, useful_life_months, salvage_value, notes, created_by, created_at, updated_at,
  staff_number, date_assigned, specifications,
  ram_option_id, storage_option_id, processor_option_id, os_option_id, acquisition_type`;

const RELATIONS_SELECT = `
  a.id, a.asset_tag, a.name, a.category_id, a.model_number, a.serial_number,
  a.location_id, a.department_id, a.image_path, a.assigned_user_id, a.owner_name, a.owner_email,
  a.condition_id, a.status_id, a.vendor_id, a.invoice_number, a.purchase_date, a.purchase_cost, a.warranty_expiry,
  a.depreciation_method, a.useful_life_months, a.salvage_value, a.notes, a.created_by,
  a.created_at, a.updated_at, a.staff_number, a.date_assigned, a.specifications,
  a.ram_option_id, a.storage_option_id, a.processor_option_id, a.os_option_id, a.acquisition_type,
  spec_ram.name AS ram_name, spec_storage.name AS storage_name,
  spec_processor.name AS processor_name, spec_os.name AS os_name,
  c.name AS category_name, l.name AS location_name, d.name AS department_name,
  cond.name AS condition_name, st.name AS status_name, v.name AS vendor_name,
  au.full_name AS assigned_user_name, cb.full_name AS created_by_name
`;

export const RELATIONS_JOIN = `
  FROM assets a
  JOIN categories c ON c.id = a.category_id
  JOIN locations l ON l.id = a.location_id
  JOIN departments d ON d.id = a.department_id
  JOIN asset_conditions cond ON cond.id = a.condition_id
  JOIN asset_statuses st ON st.id = a.status_id
  LEFT JOIN vendors v ON v.id = a.vendor_id
  LEFT JOIN users au ON au.id = a.assigned_user_id
  JOIN users cb ON cb.id = a.created_by
  LEFT JOIN specification_options spec_ram ON spec_ram.id = a.ram_option_id
  LEFT JOIN specification_options spec_storage ON spec_storage.id = a.storage_option_id
  LEFT JOIN specification_options spec_processor ON spec_processor.id = a.processor_option_id
  LEFT JOIN specification_options spec_os ON spec_os.id = a.os_option_id
`;

interface AssetWithRelationsRow extends AssetRow {
  category_name: string;
  location_name: string;
  department_name: string;
  condition_name: string;
  status_name: string;
  vendor_name: string | null;
  assigned_user_name: string | null;
  created_by_name: string;
  ram_name: string | null;
  storage_name: string | null;
  processor_name: string | null;
  os_name: string | null;
}

function mapAssetWithRelations(row: AssetWithRelationsRow): AssetWithRelations {
  return {
    ...mapAsset(row),
    categoryName: row.category_name,
    locationName: row.location_name,
    departmentName: row.department_name,
    conditionName: row.condition_name,
    statusName: row.status_name,
    vendorName: row.vendor_name,
    assignedUserName: row.assigned_user_name,
    createdByName: row.created_by_name,
    ramName: row.ram_name,
    storageName: row.storage_name,
    processorName: row.processor_name,
    osName: row.os_name,
  };
}

interface AssetListRow {
  id: string;
  asset_tag: string;
  name: string;
  serial_number: string;
  image_path: string | null;
  category_name: string;
  status_id: number;
  status_name: string;
  condition_name: string;
  acquisition_type: AssetListItem["acquisitionType"];
  location_id: number;
  location_name: string;
  department_id: number;
  department_name: string;
  assigned_user_id: string | null;
  assigned_user_name: string | null;
  assigned_user_email: string | null;
  owner_name: string | null;
  owner_email: string | null;
  staff_number: string | null;
  date_assigned: Date | string | null;
}

function mapAssetListItem(row: AssetListRow): AssetListItem {
  return {
    id: row.id,
    assetTag: row.asset_tag,
    name: row.name,
    serialNumber: row.serial_number,
    imagePath: row.image_path,
    categoryName: row.category_name,
    statusId: row.status_id,
    statusName: row.status_name,
    conditionName: row.condition_name,
    acquisitionType: row.acquisition_type,
    locationId: row.location_id,
    locationName: row.location_name,
    departmentId: row.department_id,
    departmentName: row.department_name,
    assignedUserId: row.assigned_user_id,
    assignedUserName: row.assigned_user_name,
    assignedUserEmail: row.assigned_user_email,
    ownerName: row.owner_name,
    ownerEmail: row.owner_email,
    staffNumber: row.staff_number,
    dateAssigned: toDateOnlyString(row.date_assigned),
  };
}

export interface AssetRequester {
  roleName: RoleName;
  departmentId: number | null;
}

/** The search term as a literal ILIKE fragment: `%`, `_` and `\` would otherwise act as pattern
 * syntax, so the `_` in `john_doe@…` would match any character. Whitespace-only searches count as
 * no search. */
function toSearchPattern(search: string | null | undefined): string | null {
  const term = search?.trim();
  return term ? term.replace(/[\\%_]/g, "\\$&") : null;
}

/** Builds the shared WHERE clause + params for list/count, including the viewer department
 * scoping enforced at the query layer per itam-conventions (consistent with Phase 2's pattern
 * in listUsers). */
export function buildAssetFilterClause(
  filters: AssetFilters,
  requester: AssetRequester,
): { where: string; params: unknown[] } {
  const params: unknown[] = [
    filters.statusIds.length ? filters.statusIds : null,
    filters.categoryIds.length ? filters.categoryIds : null,
    filters.departmentIds.length ? filters.departmentIds : null,
    filters.locationIds.length ? filters.locationIds : null,
    filters.conditionIds.length ? filters.conditionIds : null,
    toSearchPattern(filters.search),
    requester.roleName === "viewer",
    requester.departmentId,
  ];
  let where = `
    a.deleted_at IS NULL
    AND ($1::int[] IS NULL OR a.status_id = ANY($1))
    AND ($2::int[] IS NULL OR a.category_id = ANY($2))
    AND ($3::int[] IS NULL OR a.department_id = ANY($3))
    AND ($4::int[] IS NULL OR a.location_id = ANY($4))
    AND ($5::int[] IS NULL OR a.condition_id = ANY($5))
    AND ($6::text IS NULL
      OR a.asset_tag ILIKE '%' || $6 || '%'
      OR a.name ILIKE '%' || $6 || '%'
      OR a.serial_number ILIKE '%' || $6 || '%'
      OR a.invoice_number ILIKE '%' || $6 || '%'
      OR a.staff_number ILIKE '%' || $6 || '%'
      OR au.full_name ILIKE '%' || $6 || '%'
      OR au.email ILIKE '%' || $6 || '%'
      OR a.owner_name ILIKE '%' || $6 || '%'
      OR a.owner_email ILIKE '%' || $6 || '%'
      OR a.specifications ILIKE '%' || $6 || '%'
      OR spec_ram.name ILIKE '%' || $6 || '%'
      OR spec_storage.name ILIKE '%' || $6 || '%'
      OR spec_processor.name ILIKE '%' || $6 || '%'
      OR spec_os.name ILIKE '%' || $6 || '%')
    AND ($7::boolean IS FALSE OR a.department_id = $8)
  `;
  // New / refurbished: any of the chosen values, or (for "Not recorded") none set.
  const acquisition = filters.acquisition;
  if (acquisition && (acquisition.types.length || acquisition.notRecorded)) {
    params.push(acquisition.types);
    const types = `$${params.length}::text[]`;
    where += acquisition.notRecorded
      ? ` AND (a.acquisition_type = ANY(${types}) OR a.acquisition_type IS NULL)`
      : ` AND a.acquisition_type = ANY(${types})`;
  }
  // Warranty cover: any of the chosen states, judged against today.
  if (filters.warranty?.length) {
    params.push(filters.warranty);
    const states = `$${params.length}::text[]`;
    where += ` AND (CASE WHEN a.warranty_expiry IS NULL THEN 'none'
      WHEN a.warranty_expiry >= CURRENT_DATE THEN 'active' ELSE 'expired' END) = ANY(${states})`;
  }
  // Each specification kind: any of the chosen options, or (for "Not recorded") none chosen.
  // The column comes from the fixed SPEC_KIND_COLUMN map, never from the request.
  for (const kind of SPEC_KINDS) {
    const spec = filters.specifications?.[kind];
    if (!spec || (!spec.optionIds.length && !spec.notRecorded)) continue;
    const column = `a.${SPEC_KIND_COLUMN[kind]}`;
    params.push(spec.optionIds);
    const ids = `$${params.length}::int[]`;
    where += spec.notRecorded
      ? ` AND (${column} = ANY(${ids}) OR ${column} IS NULL)`
      : ` AND ${column} = ANY(${ids})`;
  }
  return { where, params };
}

/** SQL for each sortable column (lib/assetSort.ts keys) over RELATIONS_JOIN's aliases. A fixed
 * whitelist: the user's `sort` value only ever selects one of these strings, never reaches SQL.
 * Status/condition follow their admin-editable sort_order, not the alphabet. */
const ASSET_SORT_SQL: Record<AssetSort["key"], string> = {
  tag: "a.asset_tag",
  name: "lower(a.name)",
  category: "lower(c.name)",
  status: "st.sort_order",
  condition: "cond.sort_order",
  acquired: "a.acquisition_type",
  location: "lower(l.name)",
  department: "lower(d.name)",
  owner: "lower(COALESCE(au.full_name, a.owner_name))",
  email: "lower(COALESCE(au.email, a.owner_email))",
  serial: "lower(a.serial_number)",
  updated: "a.updated_at",
};

/** ORDER BY for the asset list / register: the requested column, or `fallback` when no sort was
 * asked for. Equal rows (e.g. one import's batch, which shares a timestamp) fall back to the
 * asset tag so they read in a meaningful order, then a.id so paging never shuffles them. */
export function buildAssetOrderBy(
  sort: AssetSort | null | undefined,
  fallback: string,
): string {
  if (!sort) return fallback;
  const dir = sort.dir === "desc" ? "DESC" : "ASC";
  const tagTiebreak = sort.key === "tag" ? "" : `, a.asset_tag ${dir}`;
  return `${ASSET_SORT_SQL[sort.key]} ${dir} NULLS LAST${tagTiebreak}, a.id ${dir}`;
}

export async function listAssets(
  filters: AssetFilters,
  requester: AssetRequester,
): Promise<PageResult<AssetListItem>> {
  const { where, params } = buildAssetFilterClause(filters, requester);
  const orderBy = buildAssetOrderBy(
    filters.sort,
    "a.created_at DESC, a.asset_tag DESC, a.id DESC",
  );
  const [rows, count] = await Promise.all([
    query<AssetListRow>(
      `SELECT a.id, a.asset_tag, a.name, a.serial_number, a.image_path,
              c.name AS category_name, a.status_id, st.name AS status_name,
              cond.name AS condition_name, a.acquisition_type,
              a.location_id, l.name AS location_name, a.department_id, d.name AS department_name,
              a.assigned_user_id, au.full_name AS assigned_user_name, au.email AS assigned_user_email,
              a.owner_name, a.owner_email, a.staff_number, a.date_assigned
       ${RELATIONS_JOIN}
       WHERE ${where}
       ORDER BY ${orderBy}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, filters.limit, filters.offset],
    ),
    query<{ count: string }>(
      `SELECT count(*) ${RELATIONS_JOIN} WHERE ${where}`,
      params,
    ),
  ]);
  return {
    items: rows.rows.map(mapAssetListItem),
    total: Number(count.rows[0].count),
  };
}

/** Returns null both when the asset doesn't exist and when a viewer requests one outside their
 * own department, the caller (page/route) treats both as a 404, never leaking existence. */
export async function getAssetById(
  id: string,
  requester: AssetRequester,
): Promise<AssetWithRelations | null> {
  const result = await query<AssetWithRelationsRow>(
    `SELECT ${RELATIONS_SELECT} ${RELATIONS_JOIN} WHERE a.id = $1 AND a.deleted_at IS NULL`,
    [id],
  );
  const row = result.rows[0];
  if (!row) return null;
  if (
    requester.roleName === "viewer" &&
    row.department_id !== requester.departmentId
  )
    return null;
  return mapAssetWithRelations(row);
}

/** getAssetById memoized per request, so an asset page's generateMetadata and the page itself
 * share one lookup (both pass the same memoized session object). */
export const getAssetForPage = cache(getAssetById);

/** Thrown when an asset's RAM / storage / processor / OS id isn't an option of that kind (or
 * doesn't exist). Routes turn it into a 400. */
export class InvalidSpecificationOptionError extends Error {
  constructor(public readonly kind: SpecKind) {
    super(`Choose a ${SPEC_KIND_LABEL[kind]} option from the list`);
    this.name = "InvalidSpecificationOptionError";
  }
}

const SPEC_INPUT_KEY = {
  ram: "ramOptionId",
  storage: "storageOptionId",
  processor: "processorOptionId",
  os: "osOptionId",
} as const satisfies Record<SpecKind, keyof AssetInput>;

/** Checks every specification id the input sets points at an option of its own kind. The FK
 * alone would accept a storage option in the RAM column. */
async function assertSpecificationKinds(
  client: PoolClient,
  input: AssetInput,
): Promise<void> {
  const wanted = SPEC_KINDS.filter((k) => input[SPEC_INPUT_KEY[k]] != null);
  if (wanted.length === 0) return;
  const result = await client.query<{ id: number; kind: string }>(
    `SELECT id, kind FROM specification_options WHERE id = ANY($1::int[])`,
    [wanted.map((k) => input[SPEC_INPUT_KEY[k]])],
  );
  for (const kind of wanted) {
    const id = input[SPEC_INPUT_KEY[kind]];
    if (!result.rows.some((r) => r.id === id && r.kind === kind)) {
      throw new InvalidSpecificationOptionError(kind);
    }
  }
}

/** Inserts the asset and its `created` audit row on `client` (the caller owns the transaction). */
async function insertAsset(
  client: PoolClient,
  input: AssetInput,
  createdBy: string,
  auditNote: string | null = null,
): Promise<Asset> {
  await assertSpecificationKinds(client, input);
  const result = await client.query<AssetRow>(
    `INSERT INTO assets (
         asset_tag, name, category_id, model_number, serial_number, location_id, department_id,
         assigned_user_id, owner_name, owner_email, condition_id, status_id, vendor_id,
         purchase_date, purchase_cost, warranty_expiry, depreciation_method, useful_life_months,
         salvage_value, notes, created_by, invoice_number, staff_number, date_assigned,
         specifications, ram_option_id, storage_option_id, processor_option_id, os_option_id,
         acquisition_type
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,
         $23,$24,$25,$26,$27,$28,$29,$30)
       RETURNING ${SELECT_COLUMNS}`,
    [
      input.assetTag,
      input.name,
      input.categoryId,
      input.modelNumber,
      input.serialNumber,
      input.locationId,
      input.departmentId,
      input.assignedUserId,
      input.ownerName,
      input.ownerEmail,
      input.conditionId,
      input.statusId,
      input.vendorId,
      input.purchaseDate,
      input.purchaseCost,
      input.warrantyExpiry,
      input.depreciationMethod,
      input.usefulLifeMonths,
      input.salvageValue,
      input.notes,
      createdBy,
      input.invoiceNumber,
      input.staffNumber,
      input.dateAssigned,
      input.specifications,
      input.ramOptionId,
      input.storageOptionId,
      input.processorOptionId,
      input.osOptionId,
      input.acquisitionType,
    ],
  );
  const asset = mapAsset(result.rows[0]);
  await client.query(
    `INSERT INTO asset_audit_log (asset_id, action_type, note, performed_by) VALUES ($1, 'created', $2, $3)`,
    [asset.id, auditNote, createdBy],
  );
  return asset;
}

/** `accessories`, when given, is attached in the same transaction (with its own audit rows) so
 * a rejected accessory list (e.g. a locked status) never leaves a half-created asset. */
export async function createAsset(
  input: AssetInput,
  createdBy: string,
  accessories?: AssetAccessoryInput[],
): Promise<{ asset: Asset; accessoryChanges: AccessoryChange[] }> {
  return withTransaction(async (client) => {
    const asset = await insertAsset(client, input, createdBy);
    const accessoryChanges = accessories?.length
      ? ((await syncAssetAccessories(
          client,
          asset.id,
          accessories,
          createdBy,
        )) ?? [])
      : [];
    return { asset, accessoryChanges };
  });
}

/** The partial unique index that keeps a serial number on one live asset (migration 005). */
const SERIAL_UNIQUE_INDEX = "uq_assets_serial_number_live";

/** The 409 message for a unique_violation from createAsset/updateAsset: either the asset tag's
 * UNIQUE constraint or the live-serial index, in which case it names the asset holding it. */
export async function assetConflictMessage(
  err: unknown,
  input: AssetInput,
): Promise<string> {
  const constraint =
    typeof err === "object" && err !== null && "constraint" in err
      ? err.constraint
      : null;
  if (constraint !== SERIAL_UNIQUE_INDEX) return "Asset tag is already in use";
  const tag = (await findExistingSerialNumbers([input.serialNumber])).get(
    input.serialNumber.toLowerCase(),
  );
  return tag
    ? `Serial number is already recorded on asset ${tag}`
    : "Serial number is already in use";
}

/** Bulk create for the Excel import: all rows or none, in one transaction. Each asset gets the
 * usual `created` audit row, with `auditNote` (e.g. the source file) as its note. */
export async function createAssets(
  inputs: AssetInput[],
  createdBy: string,
  auditNote: string,
): Promise<Asset[]> {
  return withTransaction(async (client) => {
    const assets: Asset[] = [];
    for (const input of inputs) {
      assets.push(await insertAsset(client, input, createdBy, auditNote));
    }
    return assets;
  });
}

/** Field -> asset_audit_log action_type, per docs/asset-lifecycle-flow.md's transition rules.
 * Anything not listed here falls back to the generic "updated" action_type. */
const AUDIT_ACTION_BY_FIELD: Record<string, string> = {
  location_id: "location_change",
  department_id: "department_change",
  assigned_user_id: "owner_change",
  owner_name: "owner_change",
  owner_email: "owner_change",
  condition_id: "condition_change",
  status_id: "status_change",
};

/** Columns considered for audit-log diffing on update: everything mutable via the edit form.
 * asset_tag is included so replacing a placeholder tag (e.g. REDEEMED-001 or NOTAG-001 from the
 * legacy import) with the real label keeps the old tag in the asset's history. */
const TRACKED_FIELDS: { column: string; get: (i: AssetInput) => unknown }[] = [
  { column: "asset_tag", get: (i) => i.assetTag },
  { column: "name", get: (i) => i.name },
  { column: "category_id", get: (i) => i.categoryId },
  { column: "model_number", get: (i) => i.modelNumber },
  { column: "serial_number", get: (i) => i.serialNumber },
  { column: "location_id", get: (i) => i.locationId },
  { column: "department_id", get: (i) => i.departmentId },
  { column: "assigned_user_id", get: (i) => i.assignedUserId },
  { column: "owner_name", get: (i) => i.ownerName },
  { column: "owner_email", get: (i) => i.ownerEmail },
  { column: "staff_number", get: (i) => i.staffNumber },
  { column: "date_assigned", get: (i) => i.dateAssigned },
  { column: "ram_option_id", get: (i) => i.ramOptionId },
  { column: "storage_option_id", get: (i) => i.storageOptionId },
  { column: "processor_option_id", get: (i) => i.processorOptionId },
  { column: "os_option_id", get: (i) => i.osOptionId },
  { column: "specifications", get: (i) => i.specifications },
  { column: "condition_id", get: (i) => i.conditionId },
  { column: "status_id", get: (i) => i.statusId },
  { column: "acquisition_type", get: (i) => i.acquisitionType },
  { column: "vendor_id", get: (i) => i.vendorId },
  { column: "invoice_number", get: (i) => i.invoiceNumber },
  { column: "purchase_date", get: (i) => i.purchaseDate },
  { column: "purchase_cost", get: (i) => i.purchaseCost },
  { column: "warranty_expiry", get: (i) => i.warrantyExpiry },
  { column: "depreciation_method", get: (i) => i.depreciationMethod },
  { column: "useful_life_months", get: (i) => i.usefulLifeMonths },
  { column: "salvage_value", get: (i) => i.salvageValue },
  { column: "notes", get: (i) => i.notes },
];

function fieldFromAsset(asset: Asset, column: string): unknown {
  const map: Record<string, unknown> = {
    asset_tag: asset.assetTag,
    name: asset.name,
    category_id: asset.categoryId,
    model_number: asset.modelNumber,
    serial_number: asset.serialNumber,
    location_id: asset.locationId,
    department_id: asset.departmentId,
    assigned_user_id: asset.assignedUserId,
    owner_name: asset.ownerName,
    owner_email: asset.ownerEmail,
    staff_number: asset.staffNumber,
    date_assigned: asset.dateAssigned,
    ram_option_id: asset.ramOptionId,
    storage_option_id: asset.storageOptionId,
    processor_option_id: asset.processorOptionId,
    os_option_id: asset.osOptionId,
    specifications: asset.specifications,
    condition_id: asset.conditionId,
    status_id: asset.statusId,
    acquisition_type: asset.acquisitionType,
    vendor_id: asset.vendorId,
    invoice_number: asset.invoiceNumber,
    // mapAsset already normalizes these to plain YYYY-MM-DD (toDateOnlyString), matching
    // input.purchaseDate/warrantyExpiry from the form's <input type="date"> exactly.
    purchase_date: asset.purchaseDate,
    purchase_cost: asset.purchaseCost,
    warranty_expiry: asset.warrantyExpiry,
    depreciation_method: asset.depreciationMethod,
    useful_life_months: asset.usefulLifeMonths,
    salvage_value: asset.salvageValue,
    notes: asset.notes,
  };
  return map[column];
}

/** Strips the non-input fields off a mapped `Asset` so it can be used as the base for a
 * merge-patch (see `patchAssetFields`), the inverse of what `updateAssetInternal` writes. */
function assetToInput(asset: Asset): AssetInput {
  return {
    assetTag: asset.assetTag,
    name: asset.name,
    categoryId: asset.categoryId,
    modelNumber: asset.modelNumber,
    serialNumber: asset.serialNumber,
    locationId: asset.locationId,
    departmentId: asset.departmentId,
    assignedUserId: asset.assignedUserId,
    ownerName: asset.ownerName,
    ownerEmail: asset.ownerEmail,
    staffNumber: asset.staffNumber,
    dateAssigned: asset.dateAssigned,
    ramOptionId: asset.ramOptionId,
    storageOptionId: asset.storageOptionId,
    processorOptionId: asset.processorOptionId,
    osOptionId: asset.osOptionId,
    specifications: asset.specifications,
    conditionId: asset.conditionId,
    statusId: asset.statusId,
    acquisitionType: asset.acquisitionType,
    vendorId: asset.vendorId,
    invoiceNumber: asset.invoiceNumber,
    purchaseDate: asset.purchaseDate,
    purchaseCost: asset.purchaseCost,
    warrantyExpiry: asset.warrantyExpiry,
    depreciationMethod: asset.depreciationMethod,
    usefulLifeMonths: asset.usefulLifeMonths,
    salvageValue: asset.salvageValue,
    notes: asset.notes,
  };
}

/** Shared body for every full-column `assets` UPDATE, a full-form edit (`updateAsset`) and
 * every dedicated lifecycle action (`patchAssetFields`) below both funnel through this so the
 * field-level audit diffing (see `AUDIT_ACTION_BY_FIELD`/`TRACKED_FIELDS`) only lives once.
 * `note` (used by the lost/stolen status-change rule in docs/asset-lifecycle-flow.md) is
 * attached only to a `status_change` row, if one is written this call. */
async function updateAssetInternal(
  client: import("pg").PoolClient,
  id: string,
  inputOrMerge: AssetInput | ((before: Asset) => AssetInput),
  performedBy: string,
  note?: string | null,
  accessoriesInHand?: string[],
): Promise<AssetChange | null> {
  const existingResult = await client.query<AssetRow>(
    `SELECT ${SELECT_COLUMNS} FROM assets WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
    [id],
  );
  const existingRow = existingResult.rows[0];
  if (!existingRow) return null;
  const before = mapAsset(existingRow);
  const input =
    typeof inputOrMerge === "function" ? inputOrMerge(before) : inputOrMerge;
  await assertSpecificationKinds(client, input);

  const result = await client.query<AssetRow>(
    `UPDATE assets SET
         asset_tag = $2, name = $3, category_id = $4, model_number = $5, serial_number = $6,
         location_id = $7, department_id = $8, assigned_user_id = $9, owner_name = $10,
         owner_email = $11, condition_id = $12, status_id = $13, vendor_id = $14,
         purchase_date = $15, purchase_cost = $16, warranty_expiry = $17,
         depreciation_method = $18, useful_life_months = $19, salvage_value = $20, notes = $21,
         invoice_number = $22, staff_number = $23, date_assigned = $24, specifications = $25,
         ram_option_id = $26, storage_option_id = $27, processor_option_id = $28, os_option_id = $29,
         acquisition_type = $30
       WHERE id = $1
       RETURNING ${SELECT_COLUMNS}`,
    [
      id,
      input.assetTag,
      input.name,
      input.categoryId,
      input.modelNumber,
      input.serialNumber,
      input.locationId,
      input.departmentId,
      input.assignedUserId,
      input.ownerName,
      input.ownerEmail,
      input.conditionId,
      input.statusId,
      input.vendorId,
      input.purchaseDate,
      input.purchaseCost,
      input.warrantyExpiry,
      input.depreciationMethod,
      input.usefulLifeMonths,
      input.salvageValue,
      input.notes,
      input.invoiceNumber,
      input.staffNumber,
      input.dateAssigned,
      input.specifications,
      input.ramOptionId,
      input.storageOptionId,
      input.processorOptionId,
      input.osOptionId,
      input.acquisitionType,
    ],
  );
  const after = mapAsset(result.rows[0]);

  for (const field of TRACKED_FIELDS) {
    const oldValue = fieldFromAsset(before, field.column);
    const newValue = field.get(input);
    if (String(oldValue ?? "") === String(newValue ?? "")) continue;
    const actionType = AUDIT_ACTION_BY_FIELD[field.column] ?? "updated";
    await client.query(
      `INSERT INTO asset_audit_log (asset_id, action_type, field_name, old_value, new_value, note, performed_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        actionType,
        field.column,
        oldValue != null ? String(oldValue) : null,
        newValue != null ? String(newValue) : null,
        actionType === "status_change" ? (note ?? null) : null,
        performedBy,
      ],
    );
  }

  await voidIssueFormAfterAssetChange(client, before, after, performedBy);

  // Accessories still in hand when the asset is reported lost or stolen go back to stock.
  let accessoryChanges: AccessoryChange[] | undefined;
  if (accessoriesInHand?.length) {
    const names = await client.query<{ id: number; name: string }>(
      `SELECT id, name FROM asset_statuses WHERE id = ANY($1::int[])`,
      [[before.statusId, after.statusId]],
    );
    const nameOf = (statusId: number) =>
      names.rows.find((r) => r.id === statusId)?.name ?? "";
    const changes = await returnAccessoriesInHand(
      client,
      after,
      nameOf(before.statusId),
      nameOf(after.statusId),
      performedBy,
      accessoriesInHand,
    );
    if (changes.length > 0) accessoryChanges = changes;
  }

  return { before, after, accessoryChanges };
}

/** The row as the update's own `FOR UPDATE` read found it, and as written. Returned by every
 * asset write so the notification triggers diff against the locked pre-update state rather
 * than a separate, racy read. `accessoryChanges` is set when the same save also changed the
 * accessory list (the full edit), or a lost / stolen report returned some to stock. */
export interface AssetChange {
  before: Asset;
  after: Asset;
  accessoryChanges?: AccessoryChange[];
}

/** `accessories` undefined leaves the asset's accessory list untouched; otherwise it replaces
 * it in the same transaction, checked against the status this edit writes. */
export async function updateAsset(
  id: string,
  input: AssetInput,
  performedBy: string,
  accessories?: AssetAccessoryInput[],
): Promise<AssetChange | null> {
  return withTransaction(async (client) => {
    const change = await updateAssetInternal(client, id, input, performedBy);
    if (change && accessories) {
      change.accessoryChanges = [
        ...(change.accessoryChanges ?? []),
        ...((await syncAssetAccessories(
          client,
          id,
          accessories,
          performedBy,
        )) ?? []),
      ];
    }
    return change;
  });
}

/** Shared by every dedicated lifecycle action (transfer/condition/status change): merges `patch`
 * over whatever `updateAssetInternal`'s own `FOR UPDATE` read finds (not a separate unlocked
 * read, a stale merge base could otherwise silently revert a field touched by a concurrent
 * transaction), so only the touched fields generate audit rows. */
async function patchAssetFields(
  id: string,
  patch: Partial<AssetInput> | ((before: Asset) => Partial<AssetInput>),
  performedBy: string,
  note?: string | null,
  accessoriesInHand?: string[],
): Promise<AssetChange | null> {
  return withTransaction((client) =>
    updateAssetInternal(
      client,
      id,
      (before) => ({
        ...assetToInput(before),
        ...(typeof patch === "function" ? patch(before) : patch),
      }),
      performedBy,
      note,
      accessoriesInHand,
    ),
  );
}

export interface TransferInput {
  locationId?: number;
  departmentId?: number;
  assignedUserId?: string | null;
  ownerName?: string | null;
  ownerEmail?: string | null;
  /** Only applied when the owner changes: the new owner's details, blank unless given. */
  staffNumber?: string | null;
  dateAssigned?: string | null;
  /** Optional status change in the same step (never disposed/lost/stolen, see the route). */
  statusId?: number;
}

/** Transfer action (phase-5-asset-lifecycle Step 1): location/department/owner change in one
 * submission. Owner fields are dual-mode per itam-schema-reference, setting `assignedUserId`
 * clears the free-text owner fields and vice versa, mirroring AssetForm's owner-mode toggle. */
export async function transferAsset(
  id: string,
  input: TransferInput,
  performedBy: string,
): Promise<AssetChange | null> {
  const patch: Partial<AssetInput> = {};
  if (input.locationId !== undefined) patch.locationId = input.locationId;
  if (input.departmentId !== undefined) patch.departmentId = input.departmentId;
  if (input.assignedUserId !== undefined) {
    patch.assignedUserId = input.assignedUserId;
    if (input.assignedUserId) {
      patch.ownerName = null;
      patch.ownerEmail = null;
    }
  }
  if (input.ownerName !== undefined) {
    patch.ownerName = input.ownerName;
    patch.ownerEmail = input.ownerEmail ?? null;
    if (input.ownerName) patch.assignedUserId = null;
  }
  if (input.statusId !== undefined) patch.statusId = input.statusId;
  return patchAssetFields(
    id,
    (before) =>
      // Staff number and date assigned describe the owner, so a new owner never inherits them.
      ownerChanged(before, patch)
        ? {
            ...patch,
            staffNumber: input.staffNumber ?? null,
            dateAssigned: input.dateAssigned ?? null,
          }
        : patch,
    performedBy,
  );
}

/** Whether `patch` hands the asset to a different person: another system user, or an external
 * owner with a different name (compared ignoring case and surrounding spaces). */
function ownerChanged(before: Asset, patch: Partial<AssetInput>): boolean {
  const assignedUserId =
    patch.assignedUserId !== undefined
      ? patch.assignedUserId
      : before.assignedUserId;
  if (assignedUserId) return assignedUserId !== before.assignedUserId;
  if (before.assignedUserId) return true;
  const ownerName =
    patch.ownerName !== undefined ? patch.ownerName : before.ownerName;
  return (
    (ownerName ?? "").trim().toLowerCase() !==
    (before.ownerName ?? "").trim().toLowerCase()
  );
}

/** The staff number most recently recorded for a person, for the Transfer dialog: from another
 * asset they own, else the payroll number on the latest issue form issued to them. A system user
 * is matched by id, an external owner by email. "" when there is none. */
export async function findStaffNumber(owner: {
  userId: string | null;
  email: string | null;
}): Promise<string> {
  if (!owner.userId && !owner.email) return "";
  const result = await query<{ staff_number: string }>(
    `SELECT staff_number FROM (
       SELECT staff_number, updated_at AS at, 1 AS source FROM assets
       WHERE deleted_at IS NULL AND btrim(coalesce(staff_number, '')) <> ''
         AND CASE WHEN $1::uuid IS NOT NULL THEN assigned_user_id = $1::uuid
                  ELSE assigned_user_id IS NULL AND lower(owner_email) = lower($2) END
       UNION ALL
       SELECT payroll_number, created_at, 2 FROM equipment_issue_forms
       WHERE CASE WHEN $1::uuid IS NOT NULL THEN issued_to_user_id = $1::uuid
                  ELSE issued_to_user_id IS NULL AND lower(recipient_email) = lower($2) END
     ) s
     ORDER BY source, at DESC LIMIT 1`,
    [owner.userId, owner.email],
  );
  return result.rows[0]?.staff_number ?? "";
}

/** Condition change action (phase-5-asset-lifecycle Step 2). */
export async function changeAssetCondition(
  id: string,
  conditionId: number,
  performedBy: string,
  statusId?: number,
): Promise<AssetChange | null> {
  return patchAssetFields(
    id,
    statusId === undefined ? { conditionId } : { conditionId, statusId },
    performedBy,
  );
}

/** Status change action (phase-5-asset-lifecycle Step 3). Transition-rule enforcement (disposed
 * blocked, lost/stolen requires `note`) lives in the API route, which resolves status names
 * before calling this, this function only applies the change and attaches `note` to the
 * `status_change` audit row when provided. */
export async function changeAssetStatus(
  id: string,
  statusId: number,
  performedBy: string,
  note?: string | null,
  conditionId?: number,
  /** Into lost / stolen: the asset's accessories still in hand, returned to stock. */
  accessoriesInHand?: string[],
): Promise<AssetChange | null> {
  return patchAssetFields(
    id,
    conditionId === undefined ? { statusId } : { statusId, conditionId },
    performedBy,
    note,
    accessoriesInHand,
  );
}

/** Soft delete (phase-5-asset-lifecycle Step 7), data-entry correction only, never disposal.
 * Every `lib/db/assets.ts` read already filters on `deleted_at IS NULL`, so this alone removes
 * the asset from every list/detail/API path immediately. */
export async function softDeleteAsset(
  id: string,
  performedBy: string,
): Promise<boolean> {
  return withTransaction(async (client) => {
    const result = await client.query(
      `UPDATE assets SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
    if ((result.rowCount ?? 0) === 0) return false;
    await client.query(
      `INSERT INTO asset_audit_log (asset_id, action_type, performed_by) VALUES ($1, 'deleted', $2)`,
      [id, performedBy],
    );
    await voidOpenIssueForm(
      client,
      id,
      "The asset record was deleted.",
      performedBy,
    );
    return true;
  });
}

export async function setAssetImagePath(
  id: string,
  imagePath: string | null,
): Promise<Asset | null> {
  const result = await query<AssetRow>(
    `UPDATE assets SET image_path = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING ${SELECT_COLUMNS}`,
    [id, imagePath],
  );
  return result.rows[0] ? mapAsset(result.rows[0]) : null;
}

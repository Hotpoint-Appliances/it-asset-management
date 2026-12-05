import type { PoolClient } from "pg";
import { query, withTransaction, isUniqueViolation } from "./query";
import { toDateOnlyString, toIsoString } from "./dates";
import { IN_STOCK_SQL } from "./accessoryTypes";
import { formatLookupName } from "@/lib/badgeVariants";
import type { AccessoryFilters } from "@/lib/accessories/register";
import type {
  AccessoryAuditEntry,
  AccessoryAvailabilityCounts,
  AccessoryFilterOptions,
  AccessoryItem,
  AccessoryItemUpdate,
  ImportedAccessoryInput,
  ReceiveAccessoriesInput,
} from "@/types/accessory";

/** Physical accessory items (`accessories`, migration 014), behind /accessories. Staff-only
 * (admin + asset_manager), so nothing here is department-scoped. Attaching to and detaching
 * from an asset lives in assetAccessories.ts. */

interface AccessoryItemRow {
  id: string;
  tag: string;
  type_id: number;
  type_name: string;
  serial_number: string | null;
  status_id: number;
  status_name: string;
  condition_id: number;
  condition_name: string;
  asset_id: string | null;
  asset_tag: string | null;
  asset_name: string | null;
  attached_at: Date | string | null;
  vendor_id: number | null;
  vendor_name: string | null;
  invoice_number: string | null;
  purchase_date: Date | string | null;
  purchase_cost: string | null;
  warranty_expiry: Date | string | null;
  notes: string | null;
  in_stock: boolean;
  created_by_name: string;
  created_at: Date | string;
  updated_at: Date | string;
}

function mapItem(r: AccessoryItemRow): AccessoryItem {
  return {
    id: r.id,
    tag: r.tag,
    typeId: r.type_id,
    typeName: r.type_name,
    serialNumber: r.serial_number,
    statusId: r.status_id,
    statusName: r.status_name,
    conditionId: r.condition_id,
    conditionName: r.condition_name,
    assetId: r.asset_id,
    assetTag: r.asset_tag,
    assetName: r.asset_name,
    attachedAt: toIsoString(r.attached_at),
    vendorId: r.vendor_id,
    vendorName: r.vendor_name,
    invoiceNumber: r.invoice_number,
    purchaseDate: toDateOnlyString(r.purchase_date),
    purchaseCost: r.purchase_cost === null ? null : Number(r.purchase_cost),
    warrantyExpiry: toDateOnlyString(r.warranty_expiry),
    notes: r.notes,
    inStock: r.in_stock,
    createdByName: r.created_by_name,
    createdAt: toIsoString(r.created_at)!,
    updatedAt: toIsoString(r.updated_at)!,
  };
}

// `i` is the item, as IN_STOCK_SQL expects. A soft-deleted asset still names the item's asset
// (it keeps the link until someone detaches it), so the join doesn't filter on it.
const FROM_SQL = `FROM accessories i
  JOIN accessory_types t ON t.id = i.type_id
  JOIN asset_statuses s ON s.id = i.status_id
  JOIN asset_conditions c ON c.id = i.condition_id
  LEFT JOIN assets a ON a.id = i.asset_id
  LEFT JOIN vendors v ON v.id = i.vendor_id
  JOIN users u ON u.id = i.created_by`;

const SELECT_SQL = `SELECT i.id, i.tag, i.type_id, t.name AS type_name, i.serial_number,
    i.status_id, s.name AS status_name, i.condition_id, c.name AS condition_name,
    i.asset_id, a.asset_tag, a.name AS asset_name, i.attached_at,
    i.vendor_id, v.name AS vendor_name, i.invoice_number, i.purchase_date, i.purchase_cost,
    i.warranty_expiry, i.notes, (${IN_STOCK_SQL}) AS in_stock,
    u.full_name AS created_by_name, i.created_at, i.updated_at
  ${FROM_SQL}`;

/** Sort expressions; every order ends on the tag so pages don't shuffle between requests. Tags
 * are zero-padded, so they sort as text, but a 6-digit tag (ACC-100000) needs the length first. */
const SORT_SQL: Record<string, string> = {
  tag: "length(i.tag) {dir}, i.tag {dir}",
  type: "t.sort_order {dir}, t.name {dir}, length(i.tag), i.tag",
  status: "s.sort_order {dir}, length(i.tag), i.tag",
  condition: "c.sort_order {dir}, length(i.tag), i.tag",
  asset: "a.asset_tag {dir} NULLS LAST, length(i.tag), i.tag",
  purchaseDate: "i.purchase_date {dir} NULLS LAST, length(i.tag), i.tag",
};

/** WHERE clause and params for the filters. `skipAvailability` gives the base the availability
 * chips count under. */
function whereSql(
  filters: AccessoryFilters,
  { skipAvailability = false } = {},
): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  const clauses = ["i.deleted_at IS NULL"];
  const add = (sql: (p: string) => string, value: unknown) => {
    params.push(value);
    clauses.push(sql(`$${params.length}`));
  };
  if (filters.typeIds.length)
    add((p) => `i.type_id = ANY(${p})`, filters.typeIds);
  if (filters.statusIds.length)
    add((p) => `i.status_id = ANY(${p})`, filters.statusIds);
  if (filters.conditionIds.length)
    add((p) => `i.condition_id = ANY(${p})`, filters.conditionIds);
  if (filters.vendorIds.length)
    add((p) => `i.vendor_id = ANY(${p})`, filters.vendorIds);
  if (filters.search) {
    add(
      (
        p,
      ) => `(i.tag ILIKE ${p} OR i.serial_number ILIKE ${p} OR i.invoice_number ILIKE ${p}
        OR t.name ILIKE ${p} OR a.asset_tag ILIKE ${p} OR a.name ILIKE ${p} OR i.notes ILIKE ${p})`,
      `%${filters.search.replace(/[\\%_]/g, "\\$&")}%`,
    );
  }
  if (!skipAvailability && filters.availability === "in_stock") {
    clauses.push(`(${IN_STOCK_SQL})`);
  }
  if (!skipAvailability && filters.availability === "attached") {
    clauses.push("i.asset_id IS NOT NULL");
  }
  return { sql: clauses.join(" AND "), params };
}

function orderSql(filters: AccessoryFilters): string {
  return filters.sort
    ? SORT_SQL[filters.sort.key].replaceAll(
        "{dir}",
        filters.sort.dir === "desc" ? "DESC" : "ASC",
      )
    : // Newest first: what was just received is what you're looking for.
      "i.created_at DESC, length(i.tag) DESC, i.tag DESC";
}

export async function listAccessoryItems(
  filters: AccessoryFilters,
  limit: number,
  offset: number,
): Promise<{ items: AccessoryItem[]; total: number }> {
  const { sql, params } = whereSql(filters);
  const order = orderSql(filters);
  const [rows, count] = await Promise.all([
    query<AccessoryItemRow>(
      `${SELECT_SQL} WHERE ${sql} ORDER BY ${order}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    ),
    query<{ count: string }>(
      `SELECT count(*) ${FROM_SQL} WHERE ${sql}`,
      params,
    ),
  ]);
  return {
    items: rows.rows.map(mapItem),
    total: Number(count.rows[0].count),
  };
}

/** Every item matching the filters, in the list's order: the accessories register export. */
export async function listAccessoryRegister(
  filters: AccessoryFilters,
): Promise<AccessoryItem[]> {
  const { sql, params } = whereSql(filters);
  const rows = await query<AccessoryItemRow>(
    `${SELECT_SQL} WHERE ${sql} ORDER BY ${orderSql(filters)}`,
    params,
  );
  return rows.rows.map(mapItem);
}

/** The availability chips' counts, under every other filter. */
export async function countAccessoryAvailability(
  filters: AccessoryFilters,
): Promise<AccessoryAvailabilityCounts> {
  const { sql, params } = whereSql(filters, { skipAvailability: true });
  const result = await query<{
    all: string;
    in_stock: string;
    attached: string;
  }>(
    `SELECT count(*) AS all,
       count(*) FILTER (WHERE ${IN_STOCK_SQL}) AS in_stock,
       count(*) FILTER (WHERE i.asset_id IS NOT NULL) AS attached
     ${FROM_SQL} WHERE ${sql}`,
    params,
  );
  const r = result.rows[0];
  return {
    all: Number(r.all),
    inStock: Number(r.in_stock),
    attached: Number(r.attached),
  };
}

/** Every type (retired ones too: their items are still listed), status, condition and vendor. */
export async function listAccessoryFilterOptions(): Promise<AccessoryFilterOptions> {
  const [types, statuses, conditions, vendors] = await Promise.all([
    query<{ id: number; name: string }>(
      `SELECT id, name FROM accessory_types ORDER BY sort_order, name`,
    ),
    query<{ id: number; name: string }>(
      `SELECT id, name FROM asset_statuses ORDER BY sort_order, name`,
    ),
    query<{ id: number; name: string }>(
      `SELECT id, name FROM asset_conditions ORDER BY sort_order, name`,
    ),
    query<{ id: number; name: string }>(
      `SELECT id, name FROM vendors ORDER BY name`,
    ),
  ]);
  return {
    types: types.rows,
    statuses: statuses.rows,
    conditions: conditions.rows,
    vendors: vendors.rows,
  };
}

export async function getAccessoryItem(
  id: string,
): Promise<AccessoryItem | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const result = await query<AccessoryItemRow>(
    `${SELECT_SQL} WHERE i.id = $1 AND i.deleted_at IS NULL`,
    [id],
  );
  return result.rows[0] ? mapItem(result.rows[0]) : null;
}

/** An item's own history, newest first. Values were written as display names. */
export async function listAccessoryAudit(
  id: string,
): Promise<AccessoryAuditEntry[]> {
  const result = await query<{
    id: string;
    action_type: string;
    field_name: string | null;
    old_value: string | null;
    new_value: string | null;
    note: string | null;
    asset_id: string | null;
    asset_tag: string | null;
    performed_by_name: string;
    performed_at: Date | string;
  }>(
    `SELECT l.id, l.action_type, l.field_name, l.old_value, l.new_value, l.note,
            l.asset_id, a.asset_tag, u.full_name AS performed_by_name, l.performed_at
     FROM accessory_audit_log l
     JOIN users u ON u.id = l.performed_by
     LEFT JOIN assets a ON a.id = l.asset_id
     WHERE l.accessory_id = $1
     ORDER BY l.performed_at DESC, l.id DESC`,
    [id],
  );
  return result.rows.map((r) => ({
    id: Number(r.id),
    actionType: r.action_type,
    fieldName: r.field_name,
    oldValue: r.old_value,
    newValue: r.new_value,
    note: r.note,
    assetId: r.asset_id,
    assetTag: r.asset_tag,
    performedByName: r.performed_by_name,
    performedAt: toIsoString(r.performed_at)!,
  }));
}

/** A clear message for a rule the user can fix; routes return it as a 400 / 409. */
export class AccessoryItemError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 = 400,
    /** The serial number the error is about, so a form can point at it. */
    readonly serial?: string,
  ) {
    super(message);
    this.name = "AccessoryItemError";
  }
}

/** The serial already on another live item, case-insensitively, or null. */
async function serialTakenBy(
  client: PoolClient,
  serials: string[],
  exceptId: string | null,
): Promise<{ serial: string; tag: string } | null> {
  if (serials.length === 0) return null;
  const result = await client.query<{ serial_number: string; tag: string }>(
    `SELECT serial_number, tag FROM accessories
     WHERE deleted_at IS NULL AND lower(serial_number) = ANY($1::text[])
       AND ($2::uuid IS NULL OR id <> $2)
     LIMIT 1`,
    [serials.map((s) => s.toLowerCase()), exceptId],
  );
  const row = result.rows[0];
  return row ? { serial: row.serial_number, tag: row.tag } : null;
}

function serialInUse(taken: { serial: string; tag: string }) {
  return new AccessoryItemError(
    `Serial number ${taken.serial} is already on ${taken.tag}.`,
    409,
    taken.serial,
  );
}

async function lookupName(
  client: PoolClient,
  table: "asset_statuses" | "asset_conditions" | "vendors" | "accessory_types",
  id: number | null,
): Promise<string | null> {
  if (id === null) return null;
  const result = await client.query<{ name: string }>(
    `SELECT name FROM ${table} WHERE id = $1`,
    [id],
  );
  return result.rows[0]?.name ?? null;
}

/** Receive stock: creates `quantity` items of one type, in storage, sharing the vendor, invoice
 * and purchase details, each with the next tag and its own "created" history row. Returns the
 * new items' ids and tags in tag order. */
export async function receiveAccessories(
  input: ReceiveAccessoriesInput,
  performedBy: string,
): Promise<{ id: string; tag: string }[]> {
  return withTransaction(async (client) => {
    const type = await client.query<{ name: string; is_active: boolean }>(
      `SELECT name, is_active FROM accessory_types WHERE id = $1`,
      [input.typeId],
    );
    if (!type.rows[0]) {
      throw new AccessoryItemError("Select an accessory type.");
    }
    if (!type.rows[0].is_active) {
      throw new AccessoryItemError(
        `${type.rows[0].name} is retired. Reactivate it under Settings → Accessory types first.`,
      );
    }
    if (
      (await lookupName(client, "asset_conditions", input.conditionId)) === null
    ) {
      throw new AccessoryItemError("Select a condition.");
    }
    if (
      input.vendorId !== null &&
      (await lookupName(client, "vendors", input.vendorId)) === null
    ) {
      throw new AccessoryItemError("Select a vendor from the list.");
    }
    const taken = await serialTakenBy(client, input.serialNumbers, null);
    if (taken) throw serialInUse(taken);

    const created: { id: string; tag: string }[] = [];
    try {
      // One at a time, so tags follow the order serials were entered in.
      for (let n = 0; n < input.quantity; n++) {
        const row = await client.query<{ id: string; tag: string }>(
          `INSERT INTO accessories (type_id, serial_number, status_id, condition_id, vendor_id,
             invoice_number, purchase_date, purchase_cost, warranty_expiry, notes, created_by)
           VALUES ($1, $2, (SELECT id FROM asset_statuses WHERE name = 'in_storage'), $3, $4,
             $5, $6, $7, $8, $9, $10)
           RETURNING id, tag`,
          [
            input.typeId,
            input.serialNumbers[n] ?? null,
            input.conditionId,
            input.vendorId,
            input.invoiceNumber,
            input.purchaseDate,
            input.purchaseCost,
            input.warrantyExpiry,
            input.notes,
            performedBy,
          ],
        );
        created.push(row.rows[0]);
      }
    } catch (err) {
      // Two receipts racing for the same serial: the index catches what the pre-check missed.
      if (isUniqueViolation(err)) {
        throw new AccessoryItemError(
          "One of these serial numbers is already on another accessory.",
          409,
        );
      }
      throw err;
    }
    const note = input.invoiceNumber
      ? `Received on invoice ${input.invoiceNumber}`
      : "Received into stock";
    await client.query(
      `INSERT INTO accessory_audit_log (accessory_id, action_type, note, performed_by)
       SELECT id, 'created', $2, $3 FROM unnest($1::uuid[]) AS id`,
      [created.map((c) => c.id), note, performedBy],
    );
    return created;
  });
}

/** Accessory import: creates every checked row as an item in storage, in file order (so tags
 * follow the rows), each with a "created" history row naming the file. One transaction, so a
 * clash found here (a serial recorded or a type retired since the check) creates nothing. */
export async function importAccessories(
  inputs: ImportedAccessoryInput[],
  performedBy: string,
  note: string,
): Promise<number> {
  return withTransaction(async (client) => {
    const typeIds = [...new Set(inputs.map((i) => i.typeId))];
    const retired = await client.query<{ name: string }>(
      `SELECT name FROM accessory_types WHERE id = ANY($1::int[]) AND NOT is_active`,
      [typeIds],
    );
    if (retired.rows[0]) {
      throw new AccessoryItemError(
        `${retired.rows[0].name} was just retired. Nothing was imported; check the file again.`,
        409,
      );
    }
    const serials = inputs.flatMap((i) =>
      i.serialNumber ? [i.serialNumber] : [],
    );
    const taken = await serialTakenBy(client, serials, null);
    if (taken) {
      throw new AccessoryItemError(
        `Serial number ${taken.serial} was just recorded on ${taken.tag}. Nothing was imported; check the file again.`,
        409,
      );
    }

    const ids: string[] = [];
    try {
      for (const input of inputs) {
        const row = await client.query<{ id: string }>(
          `INSERT INTO accessories (type_id, serial_number, status_id, condition_id, vendor_id,
             invoice_number, purchase_date, purchase_cost, warranty_expiry, notes, created_by)
           VALUES ($1, $2, (SELECT id FROM asset_statuses WHERE name = 'in_storage'), $3, $4,
             $5, $6, $7, $8, $9, $10)
           RETURNING id`,
          [
            input.typeId,
            input.serialNumber,
            input.conditionId,
            input.vendorId,
            input.invoiceNumber,
            input.purchaseDate,
            input.purchaseCost,
            input.warrantyExpiry,
            input.notes,
            performedBy,
          ],
        );
        ids.push(row.rows[0].id);
      }
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new AccessoryItemError(
          "One of these serial numbers was just recorded on another accessory. Nothing was imported; check the file again.",
          409,
        );
      }
      throw err;
    }
    await client.query(
      `INSERT INTO accessory_audit_log (accessory_id, action_type, note, performed_by)
       SELECT id, 'created', $2, $3 FROM unnest($1::uuid[]) AS id`,
      [ids, note, performedBy],
    );
    return ids.length;
  });
}

const money = (v: number | null) => (v === null ? null : v.toFixed(2));

/** Saves the Edit dialog. While attached, status stays as the asset set it. Unattached items
 * can't be set active: active means attached, and attaching goes through the asset. Each
 * changed field gets a history row with display values. */
export async function updateAccessoryItem(
  id: string,
  input: AccessoryItemUpdate,
  performedBy: string,
): Promise<AccessoryItem> {
  await withTransaction(async (client) => {
    const current = await client.query<{
      serial_number: string | null;
      status_id: number;
      condition_id: number;
      asset_id: string | null;
      vendor_id: number | null;
      invoice_number: string | null;
      purchase_date: Date | string | null;
      purchase_cost: string | null;
      warranty_expiry: Date | string | null;
      notes: string | null;
    }>(
      `SELECT serial_number, status_id, condition_id, asset_id, vendor_id, invoice_number,
              purchase_date, purchase_cost, warranty_expiry, notes
       FROM accessories WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [id],
    );
    const before = current.rows[0];
    if (!before) throw new AccessoryItemError("Accessory not found", 404);

    const statusId = before.asset_id ? before.status_id : input.statusId;
    const statusName = await lookupName(client, "asset_statuses", statusId);
    if (statusName === null) throw new AccessoryItemError("Select a status.");
    if (!before.asset_id && statusName === "active") {
      throw new AccessoryItemError(
        "Active is for accessories on an asset. Add it from the asset's Accessories tab instead.",
      );
    }
    if (
      (await lookupName(client, "asset_conditions", input.conditionId)) === null
    ) {
      throw new AccessoryItemError("Select a condition.");
    }
    if (
      input.vendorId !== null &&
      (await lookupName(client, "vendors", input.vendorId)) === null
    ) {
      throw new AccessoryItemError("Select a vendor from the list.");
    }
    if (input.serialNumber) {
      const taken = await serialTakenBy(client, [input.serialNumber], id);
      if (taken) throw serialInUse(taken);
    }

    try {
      await client.query(
        `UPDATE accessories SET serial_number = $2, status_id = $3, condition_id = $4,
           vendor_id = $5, invoice_number = $6, purchase_date = $7, purchase_cost = $8,
           warranty_expiry = $9, notes = $10
         WHERE id = $1`,
        [
          id,
          input.serialNumber,
          statusId,
          input.conditionId,
          input.vendorId,
          input.invoiceNumber,
          input.purchaseDate,
          input.purchaseCost,
          input.warrantyExpiry,
          input.notes,
        ],
      );
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new AccessoryItemError(
          "This serial number is already on another accessory.",
          409,
        );
      }
      throw err;
    }

    // [field, old display value, new display value]
    const changes: [string, string | null, string | null][] = [];
    const compare = (
      field: string,
      oldValue: string | null,
      newValue: string | null,
    ) => {
      if ((oldValue ?? null) !== (newValue ?? null))
        changes.push([field, oldValue, newValue]);
    };
    const name = async (
      table: Parameters<typeof lookupName>[1],
      v: number | null,
    ) => {
      const n = await lookupName(client, table, v);
      return n === null ? null : formatLookupName(n);
    };
    compare("serial_number", before.serial_number, input.serialNumber);
    if (statusId !== before.status_id) {
      compare(
        "status",
        await name("asset_statuses", before.status_id),
        await name("asset_statuses", statusId),
      );
    }
    if (input.conditionId !== before.condition_id) {
      compare(
        "condition",
        await name("asset_conditions", before.condition_id),
        await name("asset_conditions", input.conditionId),
      );
    }
    if (input.vendorId !== before.vendor_id) {
      compare(
        "vendor",
        await name("vendors", before.vendor_id),
        await name("vendors", input.vendorId),
      );
    }
    compare("invoice_number", before.invoice_number, input.invoiceNumber);
    compare(
      "purchase_date",
      toDateOnlyString(before.purchase_date),
      input.purchaseDate,
    );
    compare(
      "purchase_cost",
      before.purchase_cost === null
        ? null
        : money(Number(before.purchase_cost)),
      money(input.purchaseCost),
    );
    compare(
      "warranty_expiry",
      toDateOnlyString(before.warranty_expiry),
      input.warrantyExpiry,
    );
    compare("notes", before.notes, input.notes);

    for (const [field, oldValue, newValue] of changes) {
      await client.query(
        `INSERT INTO accessory_audit_log (accessory_id, action_type, field_name, old_value,
           new_value, asset_id, performed_by)
         VALUES ($1, 'updated', $2, $3, $4, $5, $6)`,
        [id, field, oldValue, newValue, before.asset_id, performedBy],
      );
    }
  });
  return (await getAccessoryItem(id))!;
}

/** Soft delete, for an item entered by mistake. Only while unattached: remove it from its asset
 * first. Its row and history stay. */
export async function deleteAccessoryItem(
  id: string,
  performedBy: string,
): Promise<void> {
  await withTransaction(async (client) => {
    const current = await client.query<{ asset_id: string | null }>(
      `SELECT asset_id FROM accessories WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [id],
    );
    if (!current.rows[0])
      throw new AccessoryItemError("Accessory not found", 404);
    if (current.rows[0].asset_id) {
      throw new AccessoryItemError(
        "Remove it from its asset before deleting it.",
        409,
      );
    }
    await client.query(
      `UPDATE accessories SET deleted_at = now() WHERE id = $1`,
      [id],
    );
    await client.query(
      `INSERT INTO accessory_audit_log (accessory_id, action_type, performed_by)
       VALUES ($1, 'deleted', $2)`,
      [id, performedBy],
    );
  });
}

import { query, isForeignKeyViolation } from "./query";
import { toIsoString } from "./dates";
import type { AccessoryType, AccessoryTypeInput } from "@/types/accessory";

interface AccessoryTypeRow {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  reorder_level: number | null;
  in_stock: string;
  attached: string;
  created_at: Date | string;
}

function mapAccessoryType(row: AccessoryTypeRow): AccessoryType {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isActive: row.is_active,
    sortOrder: row.sort_order,
    reorderLevel: row.reorder_level,
    inStock: Number(row.in_stock),
    attached: Number(row.attached),
    createdAt: toIsoString(row.created_at)!,
  };
}

/** What counts as stock: live, unattached, in storage, and not in bad or worse condition. The
 * same rule as STOCK_SQL in assetAccessories.ts, which takes items from it. `i` is the item. */
export const IN_STOCK_SQL = `i.deleted_at IS NULL AND i.asset_id IS NULL
  AND i.status_id = (SELECT id FROM asset_statuses WHERE name = 'in_storage')
  AND i.condition_id NOT IN (SELECT id FROM asset_conditions WHERE name IN ('bad', 'worse'))`;

// The catalog lives in accessory_types (migration 014); each physical item is an `accessories`
// row. attached = live items on a live asset.
const SELECT_COLUMNS = `x.id, x.name, x.description, x.is_active, x.sort_order, x.reorder_level,
  x.created_at,
  (SELECT count(*) FROM accessories i WHERE i.type_id = x.id AND ${IN_STOCK_SQL}) AS in_stock,
  (SELECT count(*) FROM accessories i JOIN assets a ON a.id = i.asset_id
   WHERE i.type_id = x.id AND i.deleted_at IS NULL AND a.deleted_at IS NULL) AS attached`;

export class AccessoryTypeInUseError extends Error {
  constructor() {
    super("Accessory type has items on record");
    this.name = "AccessoryTypeInUseError";
  }
}

/** The whole catalog (it's a short admin-managed list), or only active entries for pickers. */
export async function listAccessoryTypes({
  activeOnly = false,
}: { activeOnly?: boolean } = {}): Promise<AccessoryType[]> {
  const result = await query<AccessoryTypeRow>(
    `SELECT ${SELECT_COLUMNS} FROM accessory_types x
     WHERE ($1::boolean IS FALSE OR x.is_active)
     ORDER BY x.sort_order, x.name`,
    [activeOnly],
  );
  return result.rows.map(mapAccessoryType);
}

export async function createAccessoryType(
  input: AccessoryTypeInput,
): Promise<AccessoryType> {
  const result = await query<{ id: number }>(
    `INSERT INTO accessory_types (name, description, is_active, sort_order, reorder_level)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [
      input.name,
      input.description,
      input.isActive,
      input.sortOrder,
      input.reorderLevel,
    ],
  );
  return (await getAccessoryType(result.rows[0].id))!;
}

export async function updateAccessoryType(
  id: number,
  input: AccessoryTypeInput,
): Promise<AccessoryType | null> {
  const result = await query(
    `UPDATE accessory_types
     SET name = $2, description = $3, is_active = $4, sort_order = $5, reorder_level = $6
     WHERE id = $1`,
    [
      id,
      input.name,
      input.description,
      input.isActive,
      input.sortOrder,
      input.reorderLevel,
    ],
  );
  return (result.rowCount ?? 0) > 0 ? getAccessoryType(id) : null;
}

export async function getAccessoryType(
  id: number,
): Promise<AccessoryType | null> {
  const result = await query<AccessoryTypeRow>(
    `SELECT ${SELECT_COLUMNS} FROM accessory_types x WHERE x.id = $1`,
    [id],
  );
  return result.rows[0] ? mapAccessoryType(result.rows[0]) : null;
}

/** Throws AccessoryTypeInUseError while any item of this type exists (deleted ones included,
 * their rows are still history); the admin retires the type instead. The FK is ON DELETE
 * RESTRICT, so the pre-check only exists to turn that into a clean 409, and a concurrent insert
 * is caught too. */
export async function deleteAccessoryType(id: number): Promise<boolean> {
  const used = await query(
    `SELECT 1 FROM accessories WHERE type_id = $1 LIMIT 1`,
    [id],
  );
  if ((used.rowCount ?? 0) > 0) throw new AccessoryTypeInUseError();
  try {
    const result = await query(`DELETE FROM accessory_types WHERE id = $1`, [
      id,
    ]);
    return (result.rowCount ?? 0) > 0;
  } catch (err) {
    if (isForeignKeyViolation(err)) throw new AccessoryTypeInUseError();
    throw err;
  }
}

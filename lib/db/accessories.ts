import { query, isForeignKeyViolation } from "./query";
import { toIsoString } from "./dates";
import type { Accessory, AccessoryInput } from "@/types/accessory";

interface AccessoryRow {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  asset_count: string;
  created_at: Date | string;
}

function mapAccessory(row: AccessoryRow): Accessory {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isActive: row.is_active,
    sortOrder: row.sort_order,
    assetCount: Number(row.asset_count),
    createdAt: toIsoString(row.created_at)!,
  };
}

// The catalog lives in accessory_types (migration 014); each physical item is an `accessories`
// row. asset_count = live assets with at least one item of this type attached.
const SELECT_COLUMNS = `x.id, x.name, x.description, x.is_active, x.sort_order, x.created_at,
  (SELECT count(DISTINCT i.asset_id) FROM accessories i JOIN assets a ON a.id = i.asset_id
   WHERE i.type_id = x.id AND i.deleted_at IS NULL AND a.deleted_at IS NULL) AS asset_count`;

export class AccessoryInUseError extends Error {
  constructor() {
    super("Accessory type has items on record");
    this.name = "AccessoryInUseError";
  }
}

/** The whole catalog (it's a short admin-managed list), or only active entries for pickers. */
export async function listAccessories({
  activeOnly = false,
}: { activeOnly?: boolean } = {}): Promise<Accessory[]> {
  const result = await query<AccessoryRow>(
    `SELECT ${SELECT_COLUMNS} FROM accessory_types x
     WHERE ($1::boolean IS FALSE OR x.is_active)
     ORDER BY x.sort_order, x.name`,
    [activeOnly],
  );
  return result.rows.map(mapAccessory);
}

export async function createAccessory(
  input: AccessoryInput,
): Promise<Accessory> {
  const result = await query<{ id: number }>(
    `INSERT INTO accessory_types (name, description, is_active, sort_order)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [input.name, input.description, input.isActive, input.sortOrder],
  );
  return (await getAccessory(result.rows[0].id))!;
}

export async function updateAccessory(
  id: number,
  input: AccessoryInput,
): Promise<Accessory | null> {
  const result = await query(
    `UPDATE accessory_types SET name = $2, description = $3, is_active = $4, sort_order = $5
     WHERE id = $1`,
    [id, input.name, input.description, input.isActive, input.sortOrder],
  );
  return (result.rowCount ?? 0) > 0 ? getAccessory(id) : null;
}

async function getAccessory(id: number): Promise<Accessory | null> {
  const result = await query<AccessoryRow>(
    `SELECT ${SELECT_COLUMNS} FROM accessory_types x WHERE x.id = $1`,
    [id],
  );
  return result.rows[0] ? mapAccessory(result.rows[0]) : null;
}

/** Throws AccessoryInUseError while any item of this type exists (deleted ones included, their
 * rows are still history); the admin retires the type instead. The FK is ON DELETE RESTRICT, so
 * the pre-check only exists to turn that into a clean 409, and a concurrent insert is caught too. */
export async function deleteAccessory(id: number): Promise<boolean> {
  const used = await query(
    `SELECT 1 FROM accessories WHERE type_id = $1 LIMIT 1`,
    [id],
  );
  if ((used.rowCount ?? 0) > 0) throw new AccessoryInUseError();
  try {
    const result = await query(`DELETE FROM accessory_types WHERE id = $1`, [
      id,
    ]);
    return (result.rowCount ?? 0) > 0;
  } catch (err) {
    if (isForeignKeyViolation(err)) throw new AccessoryInUseError();
    throw err;
  }
}

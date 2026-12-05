import { query } from "./query";
import type { ImportLookupRow } from "./assetImport";

/** Everything the accessory import resolves names against. Types include retired ones, so a
 * row naming one gets "retired" rather than "no such type". */
export interface AccessoryImportLookups {
  types: (ImportLookupRow & { isActive: boolean })[];
  conditions: ImportLookupRow[];
  vendors: ImportLookupRow[];
}

export async function loadAccessoryImportLookups(): Promise<AccessoryImportLookups> {
  const [types, conditions, vendors] = await Promise.all([
    query<{ id: number; name: string; is_active: boolean }>(
      `SELECT id, name, is_active FROM accessory_types ORDER BY sort_order, name`,
    ),
    query<{ id: number; name: string }>(
      `SELECT id, name FROM asset_conditions ORDER BY sort_order, name`,
    ),
    query<{ id: number; name: string }>(
      `SELECT id, name FROM vendors ORDER BY name`,
    ),
  ]);
  const plain = (r: { id: number; name: string }) => ({
    id: r.id,
    name: r.name,
    parentId: null,
  });
  return {
    types: types.rows.map((r) => ({ ...plain(r), isActive: r.is_active })),
    conditions: conditions.rows.map(plain),
    vendors: vendors.rows.map(plain),
  };
}

/** Lower-cased serial number -> the tag of the live item already using it. */
export async function findExistingAccessorySerials(
  serials: string[],
): Promise<Map<string, string>> {
  if (!serials.length) return new Map();
  const result = await query<{ serial: string; tag: string }>(
    `SELECT lower(serial_number) AS serial, tag FROM accessories
     WHERE deleted_at IS NULL AND lower(serial_number) = ANY($1)`,
    [serials.map((s) => s.toLowerCase())],
  );
  return new Map(result.rows.map((r) => [r.serial, r.tag]));
}

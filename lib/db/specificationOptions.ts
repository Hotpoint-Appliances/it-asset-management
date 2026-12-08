import { query } from "./query";
import { assertNotReferencedByAssets } from "./refCheck";
import { SPEC_KIND_COLUMN, type SpecKind } from "@/lib/specifications";
import type {
  SpecificationOption,
  SpecificationOptionInput,
} from "@/types/specificationOption";

interface SpecificationOptionRow {
  id: number;
  kind: SpecKind;
  name: string;
  sort_order: number;
  asset_count: string;
  created_at: string;
}

function mapSpecificationOption(
  row: SpecificationOptionRow,
): SpecificationOption {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    sortOrder: row.sort_order,
    assetCount: Number(row.asset_count),
    createdAt: row.created_at,
  };
}

/** Live assets using the option, through whichever column matches its kind. */
const ASSET_COUNT = `(
  SELECT count(*) FROM assets a
  WHERE a.deleted_at IS NULL AND CASE o.kind
    WHEN 'ram' THEN a.ram_option_id
    WHEN 'storage' THEN a.storage_option_id
    WHEN 'processor' THEN a.processor_option_id
    WHEN 'os' THEN a.os_option_id
  END = o.id
)`;

const SELECT_COLUMNS = `o.id, o.kind, o.name, o.sort_order, o.created_at, ${ASSET_COUNT} AS asset_count`;

/** Every option, grouped by kind in sort order. */
export async function listSpecificationOptions(): Promise<
  SpecificationOption[]
> {
  const result = await query<SpecificationOptionRow>(
    `SELECT ${SELECT_COLUMNS} FROM specification_options o
     ORDER BY o.kind, o.sort_order, lower(o.name)`,
  );
  return result.rows.map(mapSpecificationOption);
}

async function getSpecificationOption(
  id: number,
): Promise<SpecificationOption | null> {
  const result = await query<SpecificationOptionRow>(
    `SELECT ${SELECT_COLUMNS} FROM specification_options o WHERE o.id = $1`,
    [id],
  );
  return result.rows[0] ? mapSpecificationOption(result.rows[0]) : null;
}

export async function createSpecificationOption(
  input: SpecificationOptionInput,
): Promise<SpecificationOption> {
  const result = await query<{ id: number }>(
    `INSERT INTO specification_options (kind, name, sort_order) VALUES ($1, $2, $3)
     RETURNING id`,
    [input.kind, input.name, input.sortOrder],
  );
  return (await getSpecificationOption(result.rows[0].id))!;
}

/** Renames or reorders an option. Its kind never changes: assets already point at it through
 * that kind's column. Returns null when it doesn't exist or `input.kind` isn't its kind. */
export async function updateSpecificationOption(
  id: number,
  input: SpecificationOptionInput,
): Promise<SpecificationOption | null> {
  const result = await query<{ id: number }>(
    `UPDATE specification_options SET name = $3, sort_order = $4
     WHERE id = $1 AND kind = $2
     RETURNING id`,
    [id, input.kind, input.name, input.sortOrder],
  );
  return result.rows[0] ? getSpecificationOption(id) : null;
}

/** Refused (ReferencedByAssetsError) while a live asset uses it. */
export async function deleteSpecificationOption(id: number): Promise<boolean> {
  const option = await getSpecificationOption(id);
  if (!option) return false;
  await assertNotReferencedByAssets(SPEC_KIND_COLUMN[option.kind], id);
  const result = await query(
    `DELETE FROM specification_options WHERE id = $1`,
    [id],
  );
  return (result.rowCount ?? 0) > 0;
}

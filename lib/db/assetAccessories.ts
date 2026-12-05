import type { PoolClient } from "pg";
import { query, withTransaction } from "./query";
import { IN_STOCK_SQL } from "./accessoryTypes";
import { canEditAccessories, formatAccessory } from "@/lib/assetAccessories";
import { formatLookupName } from "@/lib/badgeVariants";
import type { DisposalAccessoryChoice } from "@/types/disposal";
import type {
  AssetAccessory,
  AssetAccessoryInput,
  AttachedAccessory,
} from "@/types/accessory";

interface AssetAccessoryRow {
  accessory_id: number;
  name: string;
  is_active: boolean;
  quantity: number;
  notes: string | null;
}

function mapAssetAccessory(row: AssetAccessoryRow): AssetAccessory {
  return {
    accessoryId: row.accessory_id,
    name: row.name,
    isActive: row.is_active,
    quantity: row.quantity,
    notes: row.notes,
  };
}

/** An asset's accessories grouped by type ("Charger × 2"), counted from its attached items
 * (migration 014). Items of one type can carry different notes; the group shows them all. */
const LIST_SQL = `SELECT x.type_id AS accessory_id, t.name, t.is_active,
    count(*)::int AS quantity,
    string_agg(DISTINCT x.notes, '; ') AS notes
  FROM accessories x JOIN accessory_types t ON t.id = x.type_id
  WHERE x.asset_id = $1 AND x.deleted_at IS NULL
  GROUP BY x.type_id, t.name, t.is_active, t.sort_order
  ORDER BY t.sort_order, t.name`;

/** Items that can be attached (IN_STOCK_SQL: unattached, in storage, not in a bad or worse
 * condition), oldest first. */
const STOCK_SQL = `SELECT i.id FROM accessories i
  WHERE i.type_id = $1 AND ${IN_STOCK_SQL}
  ORDER BY i.created_at, i.tag
  LIMIT $2
  FOR UPDATE OF i SKIP LOCKED`;

/** Callers check the asset itself is visible to the requester (getAssetById) first. */
export async function listAssetAccessories(
  assetId: string,
): Promise<AssetAccessory[]> {
  const result = await query<AssetAccessoryRow>(LIST_SQL, [assetId]);
  return result.rows.map(mapAssetAccessory);
}

/** One difference applied by syncAssetAccessories, as the same display snapshots the audit rows
 * store ("Charger × 2"). */
export interface AccessoryChange {
  kind: "added" | "removed" | "updated";
  before: string | null;
  after: string | null;
}

/** A request that can't be applied (locked status, unknown or retired accessory), surfaced by
 * the route as a 400. */
export class AssetAccessoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssetAccessoryError";
  }
}

/** Replaces an asset's accessory list with `items` inside the caller's transaction. A higher
 * quantity takes items of that type from stock (set active; fails with how many are in stock
 * when there aren't enough), a lower one returns the most recently attached to stock (in
 * storage). Writes one accessory_added / accessory_removed / accessory_updated audit row per
 * difference on the asset, and attached / detached rows on each item (values are
 * display snapshots, e.g. "Charger × 2", so history survives a later rename). Shared by asset
 * create, the full edit, and the detail tab's PUT, so the lock rule and the audit diffing live
 * once. The lock rule is checked against the asset's status as it stands in this transaction,
 * i.e. after a same-transaction edit, so recovering a lost asset and updating its kit in one
 * save works. Returns the changes as display lines (e.g. "Added Charger × 2", used by the
 * notification emails; empty when nothing changed), or null when the asset doesn't exist. */
export async function syncAssetAccessories(
  client: PoolClient,
  assetId: string,
  items: AssetAccessoryInput[],
  performedBy: string,
): Promise<AccessoryChange[] | null> {
  // FOR UPDATE OF a: serializes concurrent edits of the same asset's list (a no-op re-lock when
  // the caller's own UPDATE already holds it).
  const assetResult = await client.query<{ status_name: string }>(
    `SELECT st.name AS status_name FROM assets a
     JOIN asset_statuses st ON st.id = a.status_id
     WHERE a.id = $1 AND a.deleted_at IS NULL FOR UPDATE OF a`,
    [assetId],
  );
  const statusName = assetResult.rows[0]?.status_name;
  if (statusName === undefined) return null;

  const current = (
    await client.query<AssetAccessoryRow>(LIST_SQL, [assetId])
  ).rows.map(mapAssetAccessory);
  const currentById = new Map(current.map((a) => [a.accessoryId, a]));
  const nextIds = new Set(items.map((i) => i.accessoryId));

  const added = items.filter((i) => !currentById.has(i.accessoryId));
  const removed = current.filter((a) => !nextIds.has(a.accessoryId));
  const updated = items.filter((i) => {
    const before = currentById.get(i.accessoryId);
    return (
      before !== undefined &&
      (before.quantity !== i.quantity ||
        (before.notes ?? null) !== (i.notes ?? null))
    );
  });
  if (added.length + removed.length + updated.length === 0) return [];

  if (!canEditAccessories(statusName)) {
    throw new AssetAccessoryError(
      `Accessories can't be changed while the asset is ${formatLookupName(statusName).toLowerCase()}`,
    );
  }

  // Newly attached accessory types must exist and be active; an already-attached retired type
  // may stay (and have its quantity/notes edited) so retiring never forces a data change.
  const names = new Map(current.map((a) => [a.accessoryId, a.name]));
  if (added.length > 0) {
    const found = await client.query<{
      id: number;
      name: string;
      is_active: boolean;
    }>(
      `SELECT id, name, is_active FROM accessory_types WHERE id = ANY($1::int[])`,
      [added.map((a) => a.accessoryId)],
    );
    const byId = new Map(found.rows.map((r) => [r.id, r]));
    for (const a of added) {
      const row = byId.get(a.accessoryId);
      if (!row) throw new AssetAccessoryError("Accessory not found");
      if (!row.is_active) {
        throw new AssetAccessoryError(
          `${row.name} is retired and can't be added`,
        );
      }
      names.set(row.id, row.name);
    }
  }

  const statusIds = await client.query<{ name: string; id: number }>(
    `SELECT name, id FROM asset_statuses WHERE name IN ('active', 'in_storage')`,
  );
  const statusId = new Map(statusIds.rows.map((r) => [r.name, r.id]));
  const activeId = statusId.get("active");
  const inStorageId = statusId.get("in_storage");
  if (activeId === undefined || inStorageId === undefined) {
    throw new Error("The active and in_storage statuses are required");
  }

  const audit = (
    actionType: string,
    oldValue: string | null,
    newValue: string | null,
  ) =>
    client.query(
      `INSERT INTO asset_audit_log (asset_id, action_type, field_name, old_value, new_value, performed_by)
       VALUES ($1, $2, 'accessory', $3, $4, $5)`,
      [assetId, actionType, oldValue, newValue, performedBy],
    );
  const itemAudit = (ids: string[], actionType: string, note: string | null) =>
    client.query(
      `INSERT INTO accessory_audit_log (accessory_id, action_type, note, asset_id, performed_by)
       SELECT id, $2, $3, $4, $5 FROM unnest($1::uuid[]) AS id`,
      [ids, actionType, note, assetId, performedBy],
    );

  /** Takes `count` items of a type from stock and attaches them (set active, with the asset's
   * note for that type), or explains how many are available. */
  async function attachFromStock(
    typeId: number,
    count: number,
    notes: string | null,
  ) {
    const stock = await client.query<{ id: string }>(STOCK_SQL, [
      typeId,
      count,
    ]);
    if (stock.rows.length < count) {
      const name = names.get(typeId) ?? "this accessory";
      throw new AssetAccessoryError(
        stock.rows.length === 0
          ? `No ${name} in stock. Receive stock before attaching it.`
          : `Only ${stock.rows.length} ${name} in stock, ${count} needed.`,
      );
    }
    const ids = stock.rows.map((r) => r.id);
    await client.query(
      `UPDATE accessories SET asset_id = $2, attached_at = now(), status_id = $3, notes = $4
       WHERE id = ANY($1::uuid[])`,
      [ids, assetId, activeId, notes],
    );
    await itemAudit(ids, "attached", null);
  }

  /** Detaches `count` of the asset's items of a type, most recently attached first, back to
   * stock (in storage). null = all of them. */
  async function detachToStock(typeId: number, count: number | null) {
    const items = await client.query<{ id: string }>(
      `SELECT id FROM accessories
       WHERE asset_id = $1 AND type_id = $2 AND deleted_at IS NULL
       ORDER BY attached_at DESC NULLS LAST, tag DESC
       LIMIT $3
       FOR UPDATE`,
      [assetId, typeId, count],
    );
    const ids = items.rows.map((r) => r.id);
    await client.query(
      `UPDATE accessories SET asset_id = NULL, attached_at = NULL, status_id = $2
       WHERE id = ANY($1::uuid[])`,
      [ids, inStorageId],
    );
    await itemAudit(ids, "detached", "Returned to stock");
  }

  /** The asset's form sets one note for a type: it's written to every attached item of it. */
  async function setNotes(typeId: number, notes: string | null) {
    const changed = await client.query<{ id: string }>(
      `UPDATE accessories SET notes = $3
       WHERE asset_id = $1 AND type_id = $2 AND deleted_at IS NULL
         AND notes IS DISTINCT FROM $3
       RETURNING id`,
      [assetId, typeId, notes],
    );
    if (changed.rows.length > 0) {
      await client.query(
        `INSERT INTO accessory_audit_log (accessory_id, action_type, field_name, new_value, asset_id, performed_by)
         SELECT id, 'updated', 'notes', $2, $3, $4 FROM unnest($1::uuid[]) AS id`,
        [changed.rows.map((r) => r.id), notes, assetId, performedBy],
      );
    }
  }

  const changes: AccessoryChange[] = [];
  for (const a of removed) {
    await detachToStock(a.accessoryId, null);
    await audit("accessory_removed", formatAccessory(a), null);
    changes.push({ kind: "removed", before: formatAccessory(a), after: null });
  }
  for (const a of added) {
    await attachFromStock(a.accessoryId, a.quantity, a.notes);
    const label = formatAccessory({ ...a, name: names.get(a.accessoryId)! });
    await audit("accessory_added", null, label);
    changes.push({ kind: "added", before: null, after: label });
  }
  for (const a of updated) {
    const before = currentById.get(a.accessoryId)!;
    const delta = a.quantity - before.quantity;
    if (delta > 0) await attachFromStock(a.accessoryId, delta, a.notes);
    if (delta < 0) await detachToStock(a.accessoryId, -delta);
    if ((before.notes ?? null) !== (a.notes ?? null)) {
      await setNotes(a.accessoryId, a.notes);
    }
    const from = formatAccessory(before);
    const to = formatAccessory({ ...a, name: before.name });
    await audit("accessory_updated", from, to);
    changes.push({ kind: "updated", before: from, after: to });
  }

  // Bumps updated_at via the trigger, so the asset's "Last updated" reflects kit changes too.
  await client.query(`UPDATE assets SET updated_at = now() WHERE id = $1`, [
    assetId,
  ]);
  return changes;
}

interface AttachedAccessoryRow {
  id: string;
  tag: string;
  type_id: number;
  type_name: string;
  type_active: boolean;
  serial_number: string | null;
  status_name: string;
  condition_name: string;
  notes: string | null;
}

function mapAttached(row: AttachedAccessoryRow): AttachedAccessory {
  return {
    id: row.id,
    tag: row.tag,
    typeId: row.type_id,
    typeName: row.type_name,
    typeActive: row.type_active,
    serialNumber: row.serial_number,
    statusName: row.status_name,
    conditionName: row.condition_name,
    notes: row.notes,
  };
}

const ITEM_COLUMNS = `i.id, i.tag, i.type_id, t.name AS type_name, t.is_active AS type_active,
    i.serial_number, st.name AS status_name, c.name AS condition_name, i.notes`;
const ITEM_FROM = `FROM accessories i
  JOIN accessory_types t ON t.id = i.type_id
  JOIN asset_statuses st ON st.id = i.status_id
  JOIN asset_conditions c ON c.id = i.condition_id`;
const ITEM_SELECT = `SELECT ${ITEM_COLUMNS} ${ITEM_FROM}`;

/** The items attached to an asset, by type then tag. Callers check the asset is visible to the
 * requester first. */
export async function listAssetAccessoryItems(
  assetId: string,
): Promise<AttachedAccessory[]> {
  const result = await query<AttachedAccessoryRow>(
    `${ITEM_SELECT}
     WHERE i.asset_id = $1 AND i.deleted_at IS NULL
     ORDER BY t.sort_order, t.name, i.tag`,
    [assetId],
  );
  return result.rows.map(mapAttached);
}

/** Every in-stock item of an active type, for the asset editor's picker: by type, then oldest
 * first (the one it preselects). */
export async function listStockForPicking(): Promise<AttachedAccessory[]> {
  const result = await query<AttachedAccessoryRow>(
    `${ITEM_SELECT}
     WHERE t.is_active AND ${IN_STOCK_SQL}
     ORDER BY t.sort_order, t.name, i.created_at, i.tag`,
  );
  return result.rows.map(mapAttached);
}

/** "Charger ACC-00004", the asset audit log's and the emails' snapshot of one item. */
function itemLabel(row: { type_name: string; tag: string }): string {
  return `${row.type_name} ${row.tag}`;
}

/** The asset editor's save (PUT /api/assets/[id]/accessories): makes `itemIds` exactly the
 * asset's items. Each new one must still be in stock (IN_STOCK_SQL) and of an active type; it's
 * attached and set active. Each one left out goes back to stock (in storage). Same status lock,
 * audit rows (one per item on the asset and on the item) and updated_at bump as
 * syncAssetAccessories. Returns the changes, or null when the asset doesn't exist. */
export async function setAssetAccessoryItems(
  assetId: string,
  itemIds: string[],
  performedBy: string,
): Promise<AccessoryChange[] | null> {
  return withTransaction(async (client) => {
    const assetResult = await client.query<{ status_name: string }>(
      `SELECT st.name AS status_name FROM assets a
       JOIN asset_statuses st ON st.id = a.status_id
       WHERE a.id = $1 AND a.deleted_at IS NULL FOR UPDATE OF a`,
      [assetId],
    );
    const statusName = assetResult.rows[0]?.status_name;
    if (statusName === undefined) return null;

    const current = await client.query<AttachedAccessoryRow>(
      `${ITEM_SELECT}
       WHERE i.asset_id = $1 AND i.deleted_at IS NULL
       ORDER BY t.sort_order, t.name, i.tag
       FOR UPDATE OF i`,
      [assetId],
    );
    const currentIds = new Set(current.rows.map((r) => r.id));
    const wanted = new Set(itemIds);
    const addIds = itemIds.filter((id) => !currentIds.has(id));
    const removed = current.rows.filter((r) => !wanted.has(r.id));
    if (addIds.length === 0 && removed.length === 0) return [];

    if (!canEditAccessories(statusName)) {
      throw new AssetAccessoryError(
        `Accessories can't be changed while the asset is ${formatLookupName(statusName).toLowerCase()}`,
      );
    }

    // Locked so a concurrent save (here or on another asset) can't take the same item.
    const adding = await client.query<
      AttachedAccessoryRow & { in_stock: boolean }
    >(
      `SELECT ${ITEM_COLUMNS}, (${IN_STOCK_SQL}) AS in_stock ${ITEM_FROM}
       WHERE i.id = ANY($1::uuid[])
       ORDER BY t.sort_order, t.name, i.tag
       FOR UPDATE OF i`,
      [addIds],
    );
    if (adding.rows.length < addIds.length) {
      throw new AssetAccessoryError("Accessory not found");
    }
    for (const row of adding.rows) {
      if (!row.in_stock) {
        throw new AssetAccessoryError(
          `${row.tag} is no longer in stock. Reload and choose another.`,
        );
      }
      if (!row.type_active) {
        throw new AssetAccessoryError(
          `${row.type_name} is retired and can't be added`,
        );
      }
    }

    const statusIds = await client.query<{ name: string; id: number }>(
      `SELECT name, id FROM asset_statuses WHERE name IN ('active', 'in_storage')`,
    );
    const statusId = new Map(statusIds.rows.map((r) => [r.name, r.id]));

    const changes: AccessoryChange[] = [];
    const audit = (
      actionType: string,
      before: string | null,
      after: string | null,
    ) =>
      client.query(
        `INSERT INTO asset_audit_log (asset_id, action_type, field_name, old_value, new_value, performed_by)
         VALUES ($1, $2, 'accessory', $3, $4, $5)`,
        [assetId, actionType, before, after, performedBy],
      );
    const itemAudit = (
      ids: string[],
      actionType: string,
      note: string | null,
    ) =>
      client.query(
        `INSERT INTO accessory_audit_log (accessory_id, action_type, note, asset_id, performed_by)
         SELECT id, $2, $3, $4, $5 FROM unnest($1::uuid[]) AS id`,
        [ids, actionType, note, assetId, performedBy],
      );

    if (removed.length > 0) {
      const ids = removed.map((r) => r.id);
      await client.query(
        `UPDATE accessories SET asset_id = NULL, attached_at = NULL, status_id = $2
         WHERE id = ANY($1::uuid[])`,
        [ids, statusId.get("in_storage")],
      );
      await itemAudit(ids, "detached", "Returned to stock");
      for (const r of removed) {
        await audit("accessory_removed", itemLabel(r), null);
        changes.push({ kind: "removed", before: itemLabel(r), after: null });
      }
    }
    if (adding.rows.length > 0) {
      const ids = adding.rows.map((r) => r.id);
      await client.query(
        `UPDATE accessories SET asset_id = $2, attached_at = now(), status_id = $3
         WHERE id = ANY($1::uuid[])`,
        [ids, assetId, statusId.get("active")],
      );
      await itemAudit(ids, "attached", null);
      for (const r of adding.rows) {
        await audit("accessory_added", null, itemLabel(r));
        changes.push({ kind: "added", before: null, after: itemLabel(r) });
      }
    }

    await client.query(`UPDATE assets SET updated_at = now() WHERE id = $1`, [
      assetId,
    ]);
    return changes;
  });
}

/** Statuses an asset's items share with it while it's missing (rule: "lost with the asset"). */
const MISSING_STATUSES = new Set(["lost", "stolen"]);

/** Part of disposeAsset's transaction: the asset's items either go back to stock (detached, in
 * storage) or are disposed of with it (stay attached, status disposed), with audit rows on the
 * asset (for those returned) and on each item. Items lost or stolen with the asset are disposed
 * of with it either way. Returns how many items there were. */
export async function settleAccessoriesOnDisposal(
  client: PoolClient,
  assetId: string,
  choice: DisposalAccessoryChoice,
  performedBy: string,
): Promise<number> {
  const items = await client.query<{
    id: string;
    tag: string;
    type_name: string;
    status_name: string;
  }>(
    `SELECT i.id, i.tag, t.name AS type_name, st.name AS status_name
     FROM accessories i
     JOIN accessory_types t ON t.id = i.type_id
     JOIN asset_statuses st ON st.id = i.status_id
     WHERE i.asset_id = $1 AND i.deleted_at IS NULL
     ORDER BY t.sort_order, t.name, i.tag
     FOR UPDATE OF i`,
    [assetId],
  );
  if (items.rows.length === 0) return 0;
  const tag = (
    await client.query<{ asset_tag: string }>(
      `SELECT asset_tag FROM assets WHERE id = $1`,
      [assetId],
    )
  ).rows[0]?.asset_tag;
  const statuses = await client.query<{ name: string; id: number }>(
    `SELECT name, id FROM asset_statuses WHERE name IN ('in_storage', 'disposed')`,
  );
  const statusIdOf = new Map(statuses.rows.map((r) => [r.name, r.id]));
  // Items lost or stolen with the asset aren't in hand, so they can't go back to stock.
  const returning =
    choice === "return"
      ? items.rows.filter((r) => !MISSING_STATUSES.has(r.status_name))
      : [];
  const disposing = items.rows.filter((r) => !returning.includes(r));

  if (returning.length > 0) {
    const ids = returning.map((r) => r.id);
    const statusId = statusIdOf.get("in_storage");
    await client.query(
      `UPDATE accessories SET asset_id = NULL, attached_at = NULL, status_id = $2
       WHERE id = ANY($1::uuid[])`,
      [ids, statusId],
    );
    await client.query(
      `INSERT INTO accessory_audit_log (accessory_id, action_type, note, asset_id, performed_by)
       SELECT id, 'detached', $4, $2, $3 FROM unnest($1::uuid[]) AS id`,
      [ids, assetId, performedBy, `Returned to stock when ${tag} was disposed`],
    );
    await client.query(
      `INSERT INTO asset_audit_log (asset_id, action_type, field_name, old_value, performed_by)
       SELECT $1, 'accessory_removed', 'accessory', label, $3 FROM unnest($2::text[]) AS label`,
      [assetId, returning.map(itemLabel), performedBy],
    );
  }
  if (disposing.length > 0) {
    const ids = disposing.map((r) => r.id);
    const statusId = statusIdOf.get("disposed");
    await client.query(
      `UPDATE accessories SET status_id = $2 WHERE id = ANY($1::uuid[])`,
      [ids, statusId],
    );
    await client.query(
      `INSERT INTO accessory_audit_log (accessory_id, action_type, field_name, old_value, new_value, note, asset_id, performed_by)
       SELECT id, 'updated', 'status', old, $5, $6, $3, $4
       FROM unnest($1::uuid[], $2::text[]) AS x(id, old)`,
      [
        ids,
        disposing.map((r) => formatLookupName(r.status_name)),
        assetId,
        performedBy,
        formatLookupName("disposed"),
        `Disposed of with ${tag}`,
      ],
    );
  }
  return items.rows.length;
}

/** Part of every asset status change (updateAssetInternal's transaction), so items follow the
 * asset whichever screen changed it:
 *  - Into lost or stolen: each item takes that status ("lost with the asset", it stays
 *    attached), except `inHand`, the ones still in hand, which go back to stock. Each id in
 *    `inHand` must be on the asset.
 *  - Out of lost or stolen (recovered, not disposed): items lost with it become active again.
 * Audit rows on each item, and on the asset for the ones returned to stock, which are also
 * returned as changes for the notification emails. */
export async function accessoriesFollowAssetStatus(
  client: PoolClient,
  asset: { id: string; assetTag: string },
  fromStatus: string,
  toStatus: string,
  performedBy: string,
  inHand: string[] = [],
): Promise<AccessoryChange[]> {
  const entering = MISSING_STATUSES.has(toStatus) && toStatus !== fromStatus;
  const leaving =
    MISSING_STATUSES.has(fromStatus) &&
    !MISSING_STATUSES.has(toStatus) &&
    toStatus !== "disposed";
  if (!entering && !leaving) {
    if (inHand.length > 0) {
      throw new AssetAccessoryError(
        "Accessories can only be returned to stock when the asset is reported lost or stolen",
      );
    }
    return [];
  }

  const items = await client.query<{
    id: string;
    tag: string;
    type_name: string;
    status_name: string;
  }>(
    `SELECT i.id, i.tag, t.name AS type_name, st.name AS status_name
     FROM accessories i
     JOIN accessory_types t ON t.id = i.type_id
     JOIN asset_statuses st ON st.id = i.status_id
     WHERE i.asset_id = $1 AND i.deleted_at IS NULL
     ORDER BY t.sort_order, t.name, i.tag
     FOR UPDATE OF i`,
    [asset.id],
  );
  const statuses = await client.query<{ name: string; id: number }>(
    `SELECT name, id FROM asset_statuses WHERE name = ANY($1::text[])`,
    [["active", "in_storage", toStatus]],
  );
  const statusIdOf = new Map(statuses.rows.map((r) => [r.name, r.id]));
  const setStatus = async (
    rows: { id: string; status_name: string }[],
    to: string,
    note: string,
  ) => {
    if (rows.length === 0) return;
    const ids = rows.map((r) => r.id);
    await client.query(
      `UPDATE accessories SET status_id = $2 WHERE id = ANY($1::uuid[])`,
      [ids, statusIdOf.get(to)],
    );
    await client.query(
      `INSERT INTO accessory_audit_log (accessory_id, action_type, field_name, old_value, new_value, note, asset_id, performed_by)
       SELECT id, 'updated', 'status', old, $3, $4, $5, $6
       FROM unnest($1::uuid[], $2::text[]) AS x(id, old)`,
      [
        ids,
        rows.map((r) => formatLookupName(r.status_name)),
        formatLookupName(to),
        note,
        asset.id,
        performedBy,
      ],
    );
  };

  if (leaving) {
    if (inHand.length > 0) {
      throw new AssetAccessoryError(
        "Accessories can only be returned to stock when the asset is reported lost or stolen",
      );
    }
    await setStatus(
      items.rows.filter((r) => MISSING_STATUSES.has(r.status_name)),
      "active",
      `Recovered with ${asset.assetTag}`,
    );
    return [];
  }

  const onAsset = new Set(items.rows.map((r) => r.id));
  const stray = inHand.find((id) => !onAsset.has(id));
  if (stray) {
    throw new AssetAccessoryError("That accessory isn't on this asset");
  }
  const kept = new Set(inHand);
  const returning = items.rows.filter((r) => kept.has(r.id));
  const missing = items.rows.filter((r) => !kept.has(r.id));
  const word = toStatus === "stolen" ? "Stolen" : "Lost";
  await setStatus(missing, toStatus, `${word} with ${asset.assetTag}`);

  const changes: AccessoryChange[] = [];
  if (returning.length > 0) {
    const ids = returning.map((r) => r.id);
    await client.query(
      `UPDATE accessories SET asset_id = NULL, attached_at = NULL, status_id = $2
       WHERE id = ANY($1::uuid[])`,
      [ids, statusIdOf.get("in_storage")],
    );
    await client.query(
      `INSERT INTO accessory_audit_log (accessory_id, action_type, note, asset_id, performed_by)
       SELECT id, 'detached', $4, $2, $3 FROM unnest($1::uuid[]) AS id`,
      [
        ids,
        asset.id,
        performedBy,
        `Still in hand when ${asset.assetTag} was reported ${toStatus}: returned to stock`,
      ],
    );
    for (const r of returning) {
      await client.query(
        `INSERT INTO asset_audit_log (asset_id, action_type, field_name, old_value, performed_by)
         VALUES ($1, 'accessory_removed', 'accessory', $2, $3)`,
        [asset.id, itemLabel(r), performedBy],
      );
      changes.push({ kind: "removed", before: itemLabel(r), after: null });
    }
  }
  return changes;
}

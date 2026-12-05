-- 014 — accessory items (one row per physical accessory), accessory types, stock
--
-- Why: accessories used to be a catalog *type* attached to an asset as "Charger × 2", so they
-- couldn't carry a status, condition, vendor or invoice, and there was no stock to check. Each
-- physical accessory is now its own row with an auto-generated tag (ACC-00001), and attaching
-- one to an asset takes it from stock.
--
-- Changes:
--   - `accessories` (the catalog) is renamed `accessory_types` and gains `reorder_level`
--     (stock at or below it is low; NULL = no alert). Its ids, and the FKs to them, are kept.
--   - New `accessories`: one row per item. type, tag, optional serial, status and condition
--     (the asset lookups), vendor / invoice / purchase details, notes, and `asset_id` while
--     attached. Soft-deleted like assets.
--   - New `accessory_audit_log`: each item's own history (created, attached, detached, edits).
--   - Every `asset_accessories` row becomes `quantity` items attached to the same asset: status
--     follows the asset when it is disposed / lost / stolen, otherwise active; condition good;
--     notes copied; created by / at the original attachment. Each gets a "created" history row.
--     The old table is then renamed `asset_accessories_legacy` (kept for checking, unused by
--     the app; drop it once the conversion is confirmed).
--
-- Rules (app logic):
--   - In stock = not deleted, unattached, status in_storage, condition not bad / worse.
--   - Attaching sets an item active; detaching returns it to in_storage.
--   - An asset's attached items freeze while it's disposed / lost / stolen (as before).
--
-- Already folded into schema.sql for fresh installs. Idempotent, safe to re-run.
-- Apply: psql "$DATABASE_URL" -f schema/migrations/014_accessory_items.sql

BEGIN;

-- 1. The catalog becomes accessory types. -------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.accessory_types') IS NULL THEN
    ALTER TABLE accessories RENAME TO accessory_types;
    ALTER SEQUENCE IF EXISTS accessories_id_seq RENAME TO accessory_types_id_seq;
    ALTER TRIGGER trg_accessories_updated_at ON accessory_types
      RENAME TO trg_accessory_types_updated_at;
  END IF;
END $$;

ALTER TABLE accessory_types
  ADD COLUMN IF NOT EXISTS reorder_level INT CHECK (reorder_level IS NULL OR reorder_level >= 0);

-- 2. Items. -------------------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS accessory_tag_seq;

-- ACC-00001 … ACC-99999, then ACC-100000 (never truncated).
CREATE OR REPLACE FUNCTION next_accessory_tag() RETURNS TEXT AS $$
DECLARE n BIGINT := nextval('accessory_tag_seq');
BEGIN
  RETURN 'ACC-' || lpad(n::text, greatest(5, length(n::text)), '0');
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS accessories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tag VARCHAR(20) UNIQUE NOT NULL DEFAULT next_accessory_tag(),
  type_id INT NOT NULL REFERENCES accessory_types(id) ON DELETE RESTRICT,
  serial_number VARCHAR(100), -- optional; unique among live items, case-insensitive
  status_id INT NOT NULL REFERENCES asset_statuses(id),
  condition_id INT NOT NULL REFERENCES asset_conditions(id),

  asset_id UUID REFERENCES assets(id) ON DELETE SET NULL, -- set while attached
  attached_at TIMESTAMPTZ,

  vendor_id INT REFERENCES vendors(id),
  invoice_number VARCHAR(100),
  purchase_date DATE,
  purchase_cost NUMERIC(12,2) CHECK (purchase_cost IS NULL OR purchase_cost >= 0),
  warranty_expiry DATE,
  notes TEXT,

  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
DROP TRIGGER IF EXISTS trg_accessories_updated_at ON accessories;
CREATE TRIGGER trg_accessories_updated_at BEFORE UPDATE ON accessories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE UNIQUE INDEX IF NOT EXISTS uq_accessories_serial_live
  ON accessories (lower(serial_number)) WHERE serial_number IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_accessories_asset ON accessories(asset_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_accessories_type_status ON accessories(type_id, status_id)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS accessory_audit_log (
  id BIGSERIAL PRIMARY KEY,
  accessory_id UUID NOT NULL REFERENCES accessories(id) ON DELETE CASCADE,
  action_type VARCHAR(40) NOT NULL,
  field_name VARCHAR(60),
  old_value TEXT,
  new_value TEXT,
  note TEXT,
  -- The asset involved (attached to / detached from), so its history reads without a join on
  -- the item's current asset.
  asset_id UUID REFERENCES assets(id) ON DELETE SET NULL,
  performed_by UUID NOT NULL REFERENCES users(id),
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_accessory_audit_log_item
  ON accessory_audit_log(accessory_id, performed_at DESC);

-- 3. Convert today's attachments into items, once. ----------------------------------------------
DO $$
DECLARE
  good_condition INT := coalesce(
    (SELECT id FROM asset_conditions WHERE name = 'good'),
    (SELECT id FROM asset_conditions ORDER BY sort_order, id LIMIT 1));
  active_status INT := (SELECT id FROM asset_statuses WHERE name = 'active');
BEGIN
  IF to_regclass('public.asset_accessories') IS NULL THEN
    RETURN; -- already converted
  END IF;

  WITH created AS (
    INSERT INTO accessories (type_id, status_id, condition_id, asset_id, attached_at, notes,
                             created_by, created_at)
    SELECT aa.accessory_id,
           CASE WHEN st.name IN ('disposed', 'lost', 'stolen') THEN st.id ELSE active_status END,
           good_condition, aa.asset_id, aa.created_at, aa.notes, aa.created_by, aa.created_at
    FROM asset_accessories aa
    JOIN assets a ON a.id = aa.asset_id
    JOIN asset_statuses st ON st.id = a.status_id
    JOIN accessory_types t ON t.id = aa.accessory_id
    CROSS JOIN LATERAL generate_series(1, aa.quantity)
    ORDER BY aa.created_at, a.asset_tag, t.sort_order
    RETURNING id, asset_id, created_by, created_at
  )
  INSERT INTO accessory_audit_log (accessory_id, action_type, note, asset_id, performed_by,
                                   performed_at)
  SELECT id, 'created', 'Converted from the asset''s accessory list', asset_id, created_by,
         created_at
  FROM created;

  ALTER TABLE asset_accessories RENAME TO asset_accessories_legacy;
END $$;

COMMIT;

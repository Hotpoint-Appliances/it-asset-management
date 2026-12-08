-- 016 — structured specifications: specification_options and the asset columns that use them
--
-- Why: assets.specifications was free text ("i5/16GB/256GB SSD", "Core i5, 16GB, 256GB SSD, WIN10
-- PRO", ...), so it couldn't be filtered or charted. An admin now manages four option lists in
-- Settings → Specifications: RAM, storage, processor and operating system. An asset picks at most
-- one of each, and every one is optional.
--
-- `kind` is one of 'ram' | 'storage' | 'processor' | 'os', checked in the app
-- (lib/validation/specificationOptions.ts), not with a CHECK, the same as other enums here. The
-- app also checks that an asset's ram_option_id points at a 'ram' option, and so on. Names are
-- unique per kind regardless of case, so "16GB" and "16gb" can't both exist.
--
-- assets.specifications stays and now means "Other details": anything the four lists don't
-- cover (Office version, DVD drive, screen size, touchscreen). assets.specifications_legacy keeps
-- the original free text. scripts/normalize-specifications.ts fills it when it splits the old
-- text into the four options; it is never shown or edited in the app.
--
-- Deleting an option that a live asset uses is refused in the app (lib/db/refCheck.ts).
-- ON DELETE SET NULL only covers soft-deleted assets that still point at it.
--
-- The seeds are the values found in the production register (2026-12-08). Storage gives size and
-- drive type; phone and tablet flash storage has no type.
--
-- Already folded into schema.sql for fresh installs. Idempotent, safe to re-run.
-- Apply: psql "$DATABASE_URL" -f schema/migrations/016_specification_options.sql

BEGIN;

CREATE TABLE IF NOT EXISTS specification_options (
  id SERIAL PRIMARY KEY,
  kind VARCHAR(20) NOT NULL, -- 'ram' | 'storage' | 'processor' | 'os', enforced in the app
  name VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS specification_options_kind_name_key
  ON specification_options (kind, lower(name));

ALTER TABLE assets
  ADD COLUMN IF NOT EXISTS ram_option_id INT REFERENCES specification_options(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS storage_option_id INT REFERENCES specification_options(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS processor_option_id INT REFERENCES specification_options(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS os_option_id INT REFERENCES specification_options(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS specifications_legacy TEXT;

CREATE INDEX IF NOT EXISTS idx_assets_ram_option ON assets (ram_option_id);
CREATE INDEX IF NOT EXISTS idx_assets_storage_option ON assets (storage_option_id);
CREATE INDEX IF NOT EXISTS idx_assets_processor_option ON assets (processor_option_id);
CREATE INDEX IF NOT EXISTS idx_assets_os_option ON assets (os_option_id);

INSERT INTO specification_options (kind, name, sort_order) VALUES
  ('ram', '3GB', 1), ('ram', '4GB', 2), ('ram', '6GB', 3), ('ram', '8GB', 4),
  ('ram', '10GB', 5), ('ram', '12GB', 6), ('ram', '16GB', 7), ('ram', '32GB', 8),
  ('storage', '16GB', 1), ('storage', '32GB', 2), ('storage', '64GB', 3), ('storage', '128GB', 4),
  ('storage', '250GB SSD', 5), ('storage', '256GB SSD', 6), ('storage', '512GB SSD', 7),
  ('storage', '1TB SSD', 8), ('storage', '256GB HDD', 9), ('storage', '320GB HDD', 10),
  ('storage', '500GB HDD', 11), ('storage', '512GB HDD', 12), ('storage', '1TB HDD', 13),
  ('processor', 'Intel Core i3', 1), ('processor', 'Intel Core i5', 2),
  ('processor', 'Intel Core i7', 3), ('processor', 'Apple M1 Pro', 4),
  ('processor', 'Apple M3', 5), ('processor', 'Apple M4', 6),
  ('os', 'Windows 7', 1), ('os', 'Windows 8.1', 2), ('os', 'Windows 10 Pro', 3),
  ('os', 'Windows 11 Pro', 4)
ON CONFLICT DO NOTHING;

COMMIT;

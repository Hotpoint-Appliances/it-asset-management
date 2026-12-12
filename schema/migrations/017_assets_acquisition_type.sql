-- 017 — assets.acquisition_type: whether an asset was bought new or refurbished
--
-- Why: refurbished units have a different expected life and warranty from new ones, and the
-- register couldn't tell them apart. The asset form's Condition & status section gains an
-- optional "Acquired as" drop-down (New / Refurbished), with a filter on the asset list and a
-- breakdown by category on the dashboard's Categories tab.
--
-- Values are 'new' | 'refurbished', checked in the app (lib/validation/assets.ts), not with a
-- CHECK, the same as depreciation_method. NULL means not recorded: existing assets are left
-- NULL rather than guessed.
--
-- Already folded into schema.sql for fresh installs. Idempotent, safe to re-run.
-- Apply: psql "$DATABASE_URL" -f schema/migrations/017_assets_acquisition_type.sql

BEGIN;

ALTER TABLE assets ADD COLUMN IF NOT EXISTS acquisition_type VARCHAR(20);

COMMIT;

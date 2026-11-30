-- 010 — assets.invoice_number
--
-- Why: finance reconciles assets against the supplier invoice they were bought on. The number
-- is optional free text and deliberately not unique: one invoice usually covers several assets,
-- so searching it on the Assets page lists everything bought on that invoice. NULL means none
-- was recorded; nothing needs backfilling.
--
-- Already folded into schema.sql for fresh installs. Idempotent, safe to re-run.
-- Apply: psql "$DATABASE_URL" -f schema/migrations/010_assets_invoice_number.sql

ALTER TABLE assets ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(100);

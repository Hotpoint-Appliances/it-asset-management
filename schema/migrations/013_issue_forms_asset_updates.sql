-- 013 — equipment_issue_forms.asset_updates
--
-- Why: an issue form is prefilled from the asset, so a Payroll no., Specifications or (external
-- owner) email that differs from the asset's own value was changed on purpose. The person raising
-- the form may tick "Also update the asset once signed" for it. That request is recorded here and
-- applied only when the owner signs, since a pending form can still be voided or expire.
--
-- Shape: { "<assets column>": "<the asset's value when the form was raised>" }, for any of
-- staff_number, specifications, owner_email. The new value is the form's own (payroll_number,
-- specifications, recipient_email). At signing the asset is updated only if it still holds the
-- recorded value, so an edit made in between wins. Empty object: nothing asked for.
--
-- Already folded into schema.sql for fresh installs. Idempotent, safe to re-run.
-- Apply: psql "$DATABASE_URL" -f schema/migrations/013_issue_forms_asset_updates.sql

BEGIN;

ALTER TABLE equipment_issue_forms
  ADD COLUMN IF NOT EXISTS asset_updates JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMIT;

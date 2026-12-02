-- 011 — assets.staff_number and assets.specifications
--
-- Why: both used to live only on equipment issue forms ("Payroll no." and "Specifications"), so
-- they had to be retyped or looked up on every new form. They now belong to the asset: optional,
-- editable on the asset form, importable from the template, and used first when an issue form is
-- prefilled. Raising a form fills either one that is still blank from what the form was raised
-- with (lib/db/issueForms.ts). Never overwritten that way.
--
-- staff_number belongs to the current owner: Transfer asks for it again when the owner changes.
-- specifications is capped at 1000 characters in the app (SPECIFICATIONS_MAX_LENGTH), the same as
-- on the issue form.
--
-- Backfill (only where the asset's value is still NULL):
--   specifications: the asset's most recent issue form that isn't voided and whose specifications
--     were actually recorded (not migration 008's 'Not specified').
--   staff_number: the payroll number on the asset's most recent acknowledged form, only if that
--     form was issued to the asset's current owner (same system user, or for an external owner,
--     the same email).
--
-- Already folded into schema.sql for fresh installs. Idempotent, safe to re-run.
-- Apply: psql "$DATABASE_URL" -f schema/migrations/011_assets_staff_number_specifications.sql

BEGIN;

ALTER TABLE assets ADD COLUMN IF NOT EXISTS staff_number VARCHAR(50);
ALTER TABLE assets ADD COLUMN IF NOT EXISTS specifications TEXT;

UPDATE assets a
SET specifications = f.specifications
FROM (
  SELECT DISTINCT ON (asset_id) asset_id, specifications
  FROM equipment_issue_forms
  WHERE status <> 'voided' AND btrim(specifications) NOT IN ('', 'Not specified')
  ORDER BY asset_id, created_at DESC
) f
WHERE f.asset_id = a.id AND a.specifications IS NULL;

UPDATE assets a
SET staff_number = f.payroll_number
FROM (
  SELECT DISTINCT ON (asset_id) asset_id, payroll_number, issued_to_user_id, recipient_email
  FROM equipment_issue_forms
  WHERE status = 'acknowledged'
  ORDER BY asset_id, acknowledged_at DESC
) f
WHERE f.asset_id = a.id
  AND a.staff_number IS NULL
  AND btrim(f.payroll_number) <> ''
  AND (
    (a.assigned_user_id IS NOT NULL AND f.issued_to_user_id = a.assigned_user_id)
    OR (a.assigned_user_id IS NULL AND f.issued_to_user_id IS NULL
        AND lower(f.recipient_email) = lower(a.owner_email))
  );

COMMIT;

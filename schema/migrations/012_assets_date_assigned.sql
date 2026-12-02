-- 012 — assets.date_assigned
--
-- Why: when the current owner received the asset. Optional. Imported assets often carry it from
-- the old register (the template's "Date assigned" column); otherwise it's filled when the owner
-- acknowledges an issue form.
--
-- Rules (app logic, lib/db/issueForms.ts and the Transfer action):
--   - Acknowledging an issue form sets it to the acknowledgement date (Nairobi) only while it is
--     blank, so an imported date survives, and a re-issue to the same person doesn't move it.
--   - A Transfer that changes the owner sets it to whatever the Transfer dialog gives (blank by
--     default), so the next acknowledgement fills it for the new owner.
--   - It can be edited on the asset form; it can't be in the future.
--
-- Backfill (only where still NULL): the acknowledgement date of the asset's most recent
-- acknowledged form, only if that form was issued to the asset's current owner (same system user,
-- or for an external owner, the same email).
--
-- Already folded into schema.sql for fresh installs. Idempotent, safe to re-run.
-- Apply: psql "$DATABASE_URL" -f schema/migrations/012_assets_date_assigned.sql

BEGIN;

ALTER TABLE assets ADD COLUMN IF NOT EXISTS date_assigned DATE;

UPDATE assets a
SET date_assigned = (f.acknowledged_at AT TIME ZONE 'Africa/Nairobi')::date
FROM (
  SELECT DISTINCT ON (asset_id) asset_id, acknowledged_at, issued_to_user_id, recipient_email
  FROM equipment_issue_forms
  WHERE status = 'acknowledged' AND acknowledged_at IS NOT NULL
  ORDER BY asset_id, acknowledged_at DESC
) f
WHERE f.asset_id = a.id
  AND a.date_assigned IS NULL
  AND (
    (a.assigned_user_id IS NOT NULL AND f.issued_to_user_id = a.assigned_user_id)
    OR (a.assigned_user_id IS NULL AND f.issued_to_user_id IS NULL
        AND lower(f.recipient_email) = lower(a.owner_email))
  );

COMMIT;

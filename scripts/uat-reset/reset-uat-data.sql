-- UAT reset: empty every transactional table, keep the configuration.
--
-- NOT a migration. Never copy this into schema/migrations: deploys apply every file there.
-- Read scripts/uat-reset/README.md first, and take the full pg_dump it describes.
--
-- Kept (untouched, same IDs):  roles, departments, locations, categories, vendors,
--                              asset_statuses, asset_conditions, accessory_types, system_settings, users
-- Emptied:                     assets, asset_audit_log, asset_attachments, accessories (items),
--                              accessory_audit_log, asset_maintenance, asset_disposals,
--                              equipment_issue_forms, notifications, password_reset_tokens
-- Dropped:                     asset_accessories_legacy (migration 014's pre-conversion copy), if present
-- Restarted:                   their id sequences, issue-form numbering (next form is EIF-000001)
--                              and accessory tags (next item is ACC-00001)
--
-- Run (aborts unless confirm_db names the database you're connected to):
--   psql "<DATABASE_URL>" -v confirm_db=itam_uat -f scripts/uat-reset/reset-uat-data.sql
-- Dry run (does everything, prints the result, then rolls back):
--   psql "<DATABASE_URL>" -v confirm_db=itam_uat -v dry_run=1 -f scripts/uat-reset/reset-uat-data.sql

\set ON_ERROR_STOP on

\if :{?confirm_db}
\else
  \echo 'Refusing to run: pass -v confirm_db=<name of the database you mean to reset>.'
  DO $$ BEGIN RAISE EXCEPTION 'UAT reset refused, nothing changed'; END $$;
\endif

SELECT current_database() = :'confirm_db' AS db_matches, current_database() AS connected_db \gset
\if :db_matches
\else
  \echo 'Refusing to run: connected to' :'connected_db' 'but confirm_db is' :'confirm_db'
  DO $$ BEGIN RAISE EXCEPTION 'UAT reset refused, nothing changed'; END $$;
\endif

\if :{?dry_run}
\else
  \set dry_run 0
\endif

\echo 'Row counts before:'
SELECT t.table_name, (xpath('/row/n/text()',
         query_to_xml(format('SELECT count(*) AS n FROM %I', t.table_name), false, true, '')))[1]::text::bigint AS rows
FROM information_schema.tables t
WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
ORDER BY t.table_name;

BEGIN;

-- Migration 014 keeps the old attachment rows for checking; they reference assets, so they'd
-- block the TRUNCATE below.
DROP TABLE IF EXISTS asset_accessories_legacy;

-- No CASCADE on purpose: if a table not listed here ever references one of these, TRUNCATE
-- fails instead of silently emptying it too.
TRUNCATE TABLE
  asset_audit_log,
  asset_attachments,
  accessory_audit_log,
  accessories,
  asset_maintenance,
  asset_disposals,
  equipment_issue_forms,
  notifications,
  password_reset_tokens,
  assets
RESTART IDENTITY;

-- Not owned by a column, so RESTART IDENTITY doesn't reach it.
ALTER SEQUENCE equipment_issue_form_number_seq RESTART WITH 1;
ALTER SEQUENCE accessory_tag_seq RESTART WITH 1;

\echo 'Row counts after:'
SELECT t.table_name, (xpath('/row/n/text()',
         query_to_xml(format('SELECT count(*) AS n FROM %I', t.table_name), false, true, '')))[1]::text::bigint AS rows
FROM information_schema.tables t
WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
ORDER BY t.table_name;

\if :dry_run
  ROLLBACK;
  \echo 'Dry run: rolled back, nothing changed.'
\else
  COMMIT;
  \echo 'Done. Now clear the asset files folder (see README).'
\endif

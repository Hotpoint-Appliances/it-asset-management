-- 018 — system_audit_log, and indexes for the app-wide audit log page (/audit-log)
--
-- Why: asset and accessory changes were already audited (asset_audit_log, accessory_audit_log),
-- but user management, Settings lookups and sign-ins left no trace, so "who made this person an
-- admin?" or "who deleted that vendor?" couldn't be answered. This table records them:
--   entity_type  'user' | 'auth' | 'category' | 'location' | 'department' | 'vendor'
--                | 'asset_status' | 'asset_condition' | 'specification_option' | 'accessory_type'
--   action_type  created | updated (one row per changed field) | deleted | activated
--                | deactivated | password_set | sign_in | sign_in_failed | password_changed
--                | password_reset_requested | password_reset
-- entity_label keeps the record's name as it was, so a row still reads after a hard delete.
-- performed_by is NULL only for a failed sign-in with an unknown email.
--
-- The new indexes on the two existing logs serve the page's newest-first, date-range and
-- "performed by" filters, which today's per-asset / per-item indexes can't.
--
-- Already folded into schema.sql for fresh installs. Idempotent, safe to re-run.
-- Apply: psql "$DATABASE_URL" -f schema/migrations/018_system_audit_log.sql

BEGIN;

CREATE TABLE IF NOT EXISTS system_audit_log (
  id BIGSERIAL PRIMARY KEY,
  entity_type VARCHAR(40) NOT NULL,
  entity_id TEXT,
  entity_label TEXT,
  action_type VARCHAR(40) NOT NULL,
  field_name VARCHAR(60),
  old_value TEXT,
  new_value TEXT,
  note TEXT,
  ip_address VARCHAR(64),
  performed_by UUID REFERENCES users(id),
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_system_audit_log_performed_at
  ON system_audit_log(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_audit_log_performed_by
  ON system_audit_log(performed_by);
CREATE INDEX IF NOT EXISTS idx_system_audit_log_entity
  ON system_audit_log(entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_audit_log_performed_at
  ON asset_audit_log(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_performed_by
  ON asset_audit_log(performed_by);
CREATE INDEX IF NOT EXISTS idx_accessory_audit_log_performed_at
  ON accessory_audit_log(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_accessory_audit_log_performed_by
  ON accessory_audit_log(performed_by);

COMMIT;

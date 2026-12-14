-- IT Asset Management System — Initial Schema (PostgreSQL)
-- Design decisions this schema encodes (confirmed with stakeholder):
--   1. Unified asset_audit_log table for all history (location/department/owner/condition/status changes)
--   2. Condition changes ARE logged (via asset_audit_log)
--   3. Asset ownership = assigned_user_id FK (system users) + owner_name/owner_email fallback (external/non-login owners)
--   4. Vendor, warranty, and depreciation fields included in MVP (not deferred)
--   5. Simple 3-tier RBAC: admin, asset_manager, viewer
--
-- Conventions:
--   - UUID primary keys for entities exposed in URLs / referenced across modules (users, assets)
--   - SERIAL primary keys for admin-managed lookup/reference tables
--   - created_at/updated_at on every mutable table; updated_at maintained by trigger
--   - Soft delete (deleted_at) on assets — never hard-delete an asset with history/audit records

CREATE EXTENSION IF NOT EXISTS "pgcrypto"; -- gen_random_uuid()

-- ============================================================
-- updated_at trigger helper
-- ============================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- RBAC
-- ============================================================
CREATE TABLE roles (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL,        -- admin, asset_manager, viewer
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO roles (name, description) VALUES
  ('admin', 'Full system access: manage users, lookup tables, all assets'),
  ('asset_manager', 'Create/edit/transfer/dispose assets, view all departments'),
  ('viewer', 'Read-only access, scoped to own department');

-- ============================================================
-- Supporting / lookup tables
-- ============================================================
CREATE TABLE departments (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) UNIQUE NOT NULL,
  code VARCHAR(20) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_departments_updated_at BEFORE UPDATE ON departments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE locations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  parent_location_id INT REFERENCES locations(id) ON DELETE SET NULL, -- e.g. Site > Building > Floor > Room
  address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_locations_updated_at BEFORE UPDATE ON locations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  parent_category_id INT REFERENCES categories(id) ON DELETE SET NULL, -- e.g. Hardware > Laptops
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_categories_updated_at BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE vendors (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  contact_name VARCHAR(150),
  contact_email VARCHAR(150),
  contact_phone VARCHAR(50),
  address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_vendors_updated_at BEFORE UPDATE ON vendors
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Admin-editable, deliberately NOT a hardcoded enum — guidelines flag these as fluid
CREATE TABLE asset_conditions (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO asset_conditions (name, sort_order) VALUES
  ('good', 1), ('fair', 2), ('bad', 3), ('worse', 4);

-- Settings → Specifications: one list per kind; an asset picks at most one of each (migration 016)
CREATE TABLE specification_options (
  id SERIAL PRIMARY KEY,
  kind VARCHAR(20) NOT NULL, -- 'ram' | 'storage' | 'processor' | 'os', enforced in the app
  name VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX specification_options_kind_name_key
  ON specification_options (kind, lower(name));
INSERT INTO specification_options (kind, name, sort_order) VALUES
  ('ram', '3GB', 1), ('ram', '4GB', 2), ('ram', '6GB', 3), ('ram', '8GB', 4),
  ('ram', '10GB', 5), ('ram', '12GB', 6), ('ram', '16GB', 7), ('ram', '32GB', 8),
  ('storage', '16GB', 1), ('storage', '32GB', 2), ('storage', '64GB', 3), ('storage', '128GB', 4),
  ('storage', '256GB SSD', 5), ('storage', '512GB SSD', 6), ('storage', '1TB SSD', 7),
  ('storage', '256GB HDD', 8), ('storage', '320GB HDD', 9), ('storage', '500GB HDD', 10),
  ('storage', '512GB HDD', 11), ('storage', '1TB HDD', 12),
  ('processor', 'Intel Core i3', 1), ('processor', 'Intel Core i5', 2),
  ('processor', 'Intel Core i7', 3), ('processor', 'Apple M1 Pro', 4),
  ('processor', 'Apple M3', 5), ('processor', 'Apple M4', 6),
  ('os', 'Windows 7', 1), ('os', 'Windows 8.1', 2), ('os', 'Windows 10 Pro', 3),
  ('os', 'Windows 11 Pro', 4);

CREATE TABLE asset_statuses (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO asset_statuses (name, sort_order) VALUES
  ('active', 1), ('in_storage', 2), ('reserved', 3), ('in_repair', 4),
  ('lost', 5), ('stolen', 6), ('disposed', 7),
  ('awaiting_disposal', 8), ('faulty', 9), ('beyond_repair', 10);

-- ============================================================
-- Users
-- ============================================================
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role_id INT NOT NULL REFERENCES roles(id),
  department_id INT REFERENCES departments(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  password_changed_at TIMESTAMPTZ, -- sessions issued before this are rejected (lib/auth/session.ts)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX idx_users_email ON users(email);

-- Forgotten-password links (/forgot-password): single use, 30 minutes, only the token's hash is
-- stored (lib/db/passwordResets.ts).
CREATE TABLE password_reset_tokens (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) UNIQUE NOT NULL, -- hex SHA-256 of the emailed token
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_password_reset_tokens_user ON password_reset_tokens(user_id);

-- ============================================================
-- Assets (core entity)
-- ============================================================
CREATE TABLE assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_tag VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(200) NOT NULL,

  category_id INT NOT NULL REFERENCES categories(id),
  model_number VARCHAR(100),
  serial_number VARCHAR(100) NOT NULL, -- unique among live assets, case-insensitive (uq_assets_serial_number_live)

  location_id INT NOT NULL REFERENCES locations(id),
  department_id INT NOT NULL REFERENCES departments(id),

  image_path VARCHAR(500), -- relative path under the base asset-files directory (see .env ASSET_FILES_BASE_PATH)

  -- Ownership: prefer assigned_user_id (system user); fall back to free text for non-login owners
  assigned_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  owner_name VARCHAR(150),
  owner_email VARCHAR(150),
  staff_number VARCHAR(50), -- the current owner's payroll/staff number (migration 011)
  date_assigned DATE, -- when the current owner received it; a signed issue form's date of issue fills it if blank (migration 012)

  -- Structured specifications (migration 016); each optional, each a specification_options row of its kind
  ram_option_id INT REFERENCES specification_options(id) ON DELETE SET NULL,
  storage_option_id INT REFERENCES specification_options(id) ON DELETE SET NULL,
  processor_option_id INT REFERENCES specification_options(id) ON DELETE SET NULL,
  os_option_id INT REFERENCES specification_options(id) ON DELETE SET NULL,
  specifications TEXT, -- "Other details": what the four lists don't cover; prefills issue forms (migrations 011, 016)
  specifications_legacy TEXT, -- the free text before scripts/normalize-specifications.ts split it; never shown

  condition_id INT NOT NULL REFERENCES asset_conditions(id),
  status_id INT NOT NULL REFERENCES asset_statuses(id),
  acquisition_type VARCHAR(20), -- 'new' | 'refurbished' | NULL (not recorded), enforced in lib/validation/assets.ts (migration 017)

  -- Procurement / warranty / depreciation
  vendor_id INT REFERENCES vendors(id),
  invoice_number VARCHAR(100), -- not unique: one supplier invoice can cover several assets
  purchase_date DATE,
  purchase_cost NUMERIC(12,2),
  warranty_expiry DATE,
  depreciation_method VARCHAR(30), -- 'straight_line' | NULL (not depreciated); declining_balance is out of scope, enforced in lib/validation/assets.ts (no CHECK)
  useful_life_months INT,
  salvage_value NUMERIC(12,2),

  notes TEXT,

  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ, -- soft delete; never hard-delete an asset with audit history

  CONSTRAINT chk_asset_owner CHECK (
    assigned_user_id IS NOT NULL OR owner_name IS NOT NULL
  ),
  CONSTRAINT chk_asset_serial_number CHECK (btrim(serial_number) <> '')
);
CREATE TRIGGER trg_assets_updated_at BEFORE UPDATE ON assets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_assets_asset_tag ON assets(asset_tag);
CREATE INDEX idx_assets_status ON assets(status_id);
CREATE INDEX idx_assets_category ON assets(category_id);
CREATE INDEX idx_assets_department ON assets(department_id);
CREATE INDEX idx_assets_location ON assets(location_id);
CREATE INDEX idx_assets_assigned_user ON assets(assigned_user_id);
CREATE INDEX idx_assets_ram_option ON assets(ram_option_id);
CREATE INDEX idx_assets_storage_option ON assets(storage_option_id);
CREATE INDEX idx_assets_processor_option ON assets(processor_option_id);
CREATE INDEX idx_assets_os_option ON assets(os_option_id);
CREATE INDEX idx_assets_deleted_at ON assets(deleted_at) WHERE deleted_at IS NULL;
-- A soft-deleted asset's serial can be entered again.
CREATE UNIQUE INDEX uq_assets_serial_number_live ON assets (lower(serial_number)) WHERE deleted_at IS NULL;

-- ============================================================
-- Unified audit/history log
--   Covers: created, location_change, department_change, owner_change,
--           condition_change, status_change, updated, maintenance, disposed
-- ============================================================
CREATE TABLE asset_audit_log (
  id BIGSERIAL PRIMARY KEY,
  asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  action_type VARCHAR(40) NOT NULL,
  field_name VARCHAR(60),
  old_value TEXT,
  new_value TEXT,
  note TEXT,
  performed_by UUID NOT NULL REFERENCES users(id),
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_log_asset ON asset_audit_log(asset_id, performed_at DESC);
CREATE INDEX idx_audit_log_action_type ON asset_audit_log(action_type);
CREATE INDEX idx_audit_log_performed_at ON asset_audit_log(performed_at DESC);
CREATE INDEX idx_audit_log_performed_by ON asset_audit_log(performed_by);
 
-- ============================================================
-- Attachments (invoices, warranty cards, extra photos — beyond the single image_path)
-- ============================================================
CREATE TABLE asset_attachments (
  id SERIAL PRIMARY KEY,
  asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  file_path VARCHAR(500) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_type VARCHAR(100),
  uploaded_by UUID NOT NULL REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_attachments_asset ON asset_attachments(asset_id);

-- ============================================================
-- Accessories. See migrations/002 and 014.
--   accessory_types: the admin-managed catalog (Settings), with an optional reorder level.
--   accessories: one row per physical item, tagged ACC-00001…, attached to at most one asset.
--   In stock = unattached, in_storage, condition not bad/worse. Attaching sets active, detaching
--   in_storage. An asset's items freeze while it's disposed/lost/stolen. All in app logic, with
--   accessory_added / _removed / _updated rows on the asset and per-item accessory_audit_log.
-- ============================================================
CREATE TABLE accessory_types (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE, -- retired types stay on existing items, hidden from pickers
  sort_order INT NOT NULL DEFAULT 0,
  reorder_level INT CHECK (reorder_level IS NULL OR reorder_level >= 0), -- stock at or below = low; NULL = no alert
  low_stock_alerted_at TIMESTAMPTZ, -- set when the low-stock alert goes out, cleared once restocked (migration 015)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_accessory_types_updated_at BEFORE UPDATE ON accessory_types
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
INSERT INTO accessory_types (name, sort_order) VALUES
  ('Charger', 1), ('Mouse', 2), ('Keyboard', 3), ('Docking station', 4), ('Laptop bag', 5);

CREATE SEQUENCE accessory_tag_seq;
-- ACC-00001 … ACC-99999, then ACC-100000 (never truncated).
CREATE OR REPLACE FUNCTION next_accessory_tag() RETURNS TEXT AS $$
DECLARE n BIGINT := nextval('accessory_tag_seq');
BEGIN
  RETURN 'ACC-' || lpad(n::text, greatest(5, length(n::text)), '0');
END;
$$ LANGUAGE plpgsql;

CREATE TABLE accessories (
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
CREATE TRIGGER trg_accessories_updated_at BEFORE UPDATE ON accessories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE UNIQUE INDEX uq_accessories_serial_live
  ON accessories (lower(serial_number)) WHERE serial_number IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_accessories_asset ON accessories(asset_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_accessories_type_status ON accessories(type_id, status_id) WHERE deleted_at IS NULL;

CREATE TABLE accessory_audit_log (
  id BIGSERIAL PRIMARY KEY,
  accessory_id UUID NOT NULL REFERENCES accessories(id) ON DELETE CASCADE,
  action_type VARCHAR(40) NOT NULL,
  field_name VARCHAR(60),
  old_value TEXT,
  new_value TEXT,
  note TEXT,
  asset_id UUID REFERENCES assets(id) ON DELETE SET NULL, -- the asset attached to / detached from
  performed_by UUID NOT NULL REFERENCES users(id),
  performed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_accessory_audit_log_item ON accessory_audit_log(accessory_id, performed_at DESC);
CREATE INDEX idx_accessory_audit_log_performed_at ON accessory_audit_log(performed_at DESC);
CREATE INDEX idx_accessory_audit_log_performed_by ON accessory_audit_log(performed_by);

-- ============================================================
-- Maintenance / repair events
-- ============================================================
CREATE TABLE asset_maintenance (
  id SERIAL PRIMARY KEY,
  asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  maintenance_type VARCHAR(40) NOT NULL, -- repair | service | inspection
  vendor_id INT REFERENCES vendors(id),
  scheduled_date DATE,
  completed_date DATE,
  cost NUMERIC(12,2),
  status VARCHAR(30) NOT NULL DEFAULT 'scheduled', -- scheduled | in_progress | completed | cancelled
  notes TEXT,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_maintenance_updated_at BEFORE UPDATE ON asset_maintenance
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX idx_maintenance_asset ON asset_maintenance(asset_id);

-- ============================================================
-- Disposal
-- ============================================================
CREATE TABLE asset_disposals (
  id SERIAL PRIMARY KEY,
  asset_id UUID UNIQUE NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  disposal_date DATE NOT NULL,
  disposal_method VARCHAR(30) NOT NULL, -- sold | scrapped | donated | lost | stolen | other
  disposal_value NUMERIC(12,2),
  approved_by UUID NOT NULL REFERENCES users(id),
  notes TEXT,
  attachment_path VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- Equipment issue forms: see migrations/007 and lib/db/issueForms.ts
--   Everything printed is frozen when triggered. At most one open form per asset.
-- ============================================================
CREATE SEQUENCE equipment_issue_form_number_seq;

CREATE TABLE equipment_issue_forms (
  id UUID PRIMARY KEY,
  form_number BIGINT UNIQUE NOT NULL DEFAULT nextval('equipment_issue_form_number_seq'), -- printed as EIF-000001
  asset_id UUID NOT NULL REFERENCES assets(id) ON DELETE RESTRICT, -- signed forms are never deleted
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'acknowledged', 'disputed', 'voided', 'superseded', 'expired')),

  -- Frozen when triggered
  issue_date DATE NOT NULL,
  equipment_type VARCHAR(150) NOT NULL,
  make VARCHAR(100) NOT NULL,
  model VARCHAR(200) NOT NULL,
  specifications TEXT NOT NULL,
  serial_number VARCHAR(100) NOT NULL,
  finance_asset_no VARCHAR(50) NOT NULL, -- the asset tag
  physical_condition VARCHAR(50) NOT NULL,
  condition_comment TEXT,
  accessories JSONB NOT NULL DEFAULT '[]', -- [{ name, quantity, notes }]
  department VARCHAR(150) NOT NULL,
  location VARCHAR(150) NOT NULL,
  issued_to_name VARCHAR(150) NOT NULL,
  issued_to_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  recipient_email VARCHAR(150) NOT NULL,
  payroll_number VARCHAR(50) NOT NULL,
  approved_by_name VARCHAR(255) NOT NULL, -- a HOD from the requisitions app
  approved_by_email VARCHAR(255) NOT NULL,
  remarks TEXT,
  reissue_reason VARCHAR(200),
  disclaimer JSONB NOT NULL, -- the paragraphs the recipient agreed to
  content_hash CHAR(64) NOT NULL, -- hex SHA-256 of the frozen fields, printed on the PDF
  -- Asset values to replace once signed: { column: the asset's value when raised } (migration 013)
  asset_updates JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- The emailed link
  token_hash CHAR(64) UNIQUE NOT NULL,
  token_nonce CHAR(32) NOT NULL, -- with the app secret, re-derives the link for reminders
  expires_at TIMESTAMPTZ NOT NULL,
  last_sent_at TIMESTAMPTZ,
  email_status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending', 'sent', 'failed')),
  reminder_count INT NOT NULL DEFAULT 0,

  -- Outcome
  acknowledged_at TIMESTAMPTZ,
  acknowledged_name VARCHAR(150),
  acknowledged_ip VARCHAR(64),
  acknowledged_user_agent VARCHAR(500),
  user_comments TEXT, -- optional, written when the recipient signs
  disputed_at TIMESTAMPTZ,
  dispute_reason TEXT,
  voided_at TIMESTAMPTZ,
  voided_by UUID REFERENCES users(id),
  void_reason VARCHAR(500),
  superseded_by UUID REFERENCES equipment_issue_forms(id),

  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_equipment_issue_forms_updated_at BEFORE UPDATE ON equipment_issue_forms
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX idx_issue_forms_asset ON equipment_issue_forms(asset_id, created_at DESC);
CREATE INDEX idx_issue_forms_pending ON equipment_issue_forms(expires_at) WHERE status = 'pending';
CREATE UNIQUE INDEX uq_issue_forms_open_per_asset
  ON equipment_issue_forms(asset_id) WHERE status IN ('pending', 'disputed');

-- ============================================================
-- Notifications (in-app + email-sent tracking via MSAL/Graph)
-- ============================================================
CREATE TABLE notifications (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL, -- warranty_expiring | maintenance_due | asset_assigned | asset_transferred | ...
  title VARCHAR(200) NOT NULL,
  message TEXT,
  related_asset_id UUID REFERENCES assets(id) ON DELETE SET NULL,
  link VARCHAR(300), -- app path to open instead of the asset (e.g. a low-stock alert); migration 015
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  email_sent BOOLEAN NOT NULL DEFAULT FALSE,
  -- Idempotency key for scheduled alerts (warranty_expiring / maintenance_due) so a daily run
  -- never re-sends the same one; NULL for event-driven types. See migrations/001.
  dedupe_key VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE UNIQUE INDEX uq_notifications_user_dedupe
  ON notifications(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

-- ============================================================
-- System settings (key/value config editable by admins)
-- ============================================================
CREATE TABLE system_settings (
  key VARCHAR(100) PRIMARY KEY,
  value TEXT,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_settings_updated_at BEFORE UPDATE ON system_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- System audit log (migration 018): user management, Settings lookups and sign-ins, the events
-- asset_audit_log / accessory_audit_log don't cover. entity_label keeps the record's name as it
-- was, so a row still reads after a hard delete. performed_by is NULL only for a failed sign-in
-- with an unknown email. Shown with the other two logs on the admin-only /audit-log page.
-- ============================================================
CREATE TABLE system_audit_log (
  id BIGSERIAL PRIMARY KEY,
  entity_type VARCHAR(40) NOT NULL, -- user | auth | category | location | department | vendor | asset_status | asset_condition | specification_option | accessory_type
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
CREATE INDEX idx_system_audit_log_performed_at ON system_audit_log(performed_at DESC);
CREATE INDEX idx_system_audit_log_performed_by ON system_audit_log(performed_by);
CREATE INDEX idx_system_audit_log_entity ON system_audit_log(entity_type, entity_id);

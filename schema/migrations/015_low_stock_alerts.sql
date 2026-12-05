-- 015 — low-stock alerts for accessory types, and links on notifications
--
-- Why: admins and asset managers are alerted when an accessory type's stock falls to its reorder
-- level or below. The alert goes out once per "low spell": `low_stock_alerted_at` is set when the
-- alert is sent and cleared once the type is back above its level, which re-arms it. The check
-- runs right after anything that changes stock, and in the daily scheduled run as a backstop
-- (lib/notifications/lowStock.ts).
--
-- A low-stock alert isn't about an asset, so notifications gain `link`: an app path (without the
-- /itam base path) the bell, the notifications page and the email open. When it's NULL they fall
-- back to the related asset, as before.
--
-- Already folded into schema.sql for fresh installs. Idempotent, safe to re-run.
-- Apply: psql "$DATABASE_URL" -f schema/migrations/015_low_stock_alerts.sql

ALTER TABLE accessory_types ADD COLUMN IF NOT EXISTS low_stock_alerted_at TIMESTAMPTZ;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS link VARCHAR(300);

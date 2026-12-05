# UAT reset

Empties a UAT database of everything people created while testing (assets, their history,
attachments, maintenance, disposals, issue forms, notifications, password-reset links) and keeps
its configuration exactly as it is, with the same IDs:

| Kept | Emptied |
| --- | --- |
| roles, users, departments, locations, categories, vendors, asset_statuses, asset_conditions, accessory_types, system_settings | assets, asset_audit_log, asset_attachments, accessories (the items), accessory_audit_log, asset_maintenance, asset_disposals, equipment_issue_forms, notifications, password_reset_tokens |

Their ID sequences restart, the next issue form is numbered **EIF-000001** again, and the next
accessory is tagged **ACC-00001**. The `asset_accessories_legacy` table that migration 014 kept
from before the conversion is dropped, if it's there.

**This is not a migration.** Keep it out of `schema/migrations/`, because deploys apply every
file there. The script refuses to run unless `-v confirm_db=` names the database you're
connected to.

Commands are for PowerShell on the server. Replace `itam_uat` and the connection string with
the UAT ones from its `.env.production.local`.

## 1. Stop the app

```powershell
pm2 stop <app name>   # TRUNCATE locks the tables; also stops new notifications arriving mid-reset
```

## 2. Back up

Full database (this is the real backup, and the only way back):

```powershell
$stamp = Get-Date -Format yyyyMMdd-HHmm
pg_dump -Fc -f "D:\backups\itam_uat-full-$stamp.dump" "<DATABASE_URL>"
```

Config only, as readable SQL (to copy settings to another environment, or to see what was kept):

```powershell
pg_dump --data-only --column-inserts `
  -t roles -t departments -t locations -t categories -t vendors `
  -t asset_statuses -t asset_conditions -t accessory_types -t system_settings -t users `
  -f "D:\backups\itam_uat-config-$stamp.sql" "<DATABASE_URL>"
```

That file contains every user's password hash, so store it like the full dump.

Files folder: copy `<ASSET_FILES_BASE_PATH>\assets` somewhere safe (it holds asset images,
attachments and disposal documents, one subfolder per asset).

## 3. Dry run

```powershell
psql "<DATABASE_URL>" -v confirm_db=itam_uat -v dry_run=1 -f scripts/uat-reset/reset-uat-data.sql
```

This prints row counts before and after, then rolls back. Check that only the "Emptied" tables
drop to 0.

## 4. Reset

```powershell
psql "<DATABASE_URL>" -v confirm_db=itam_uat -f scripts/uat-reset/reset-uat-data.sql
```

Then empty the files folder, because its files now belong to no asset:

```powershell
Remove-Item -Recurse -Force "<ASSET_FILES_BASE_PATH>\assets\*"
```

## 5. Start the app and check

```powershell
pm2 start <app name>
```

Sign in with an existing account. The Assets page should be empty, and Settings should still
list the same departments, locations, categories, vendors, statuses, conditions and accessory types.

## Undo

```powershell
pg_restore --clean --if-exists --no-owner --single-transaction -d "<DATABASE_URL>" "D:\backups\itam_uat-full-<stamp>.dump"
```

`--single-transaction` means a failed restore changes nothing, instead of leaving the database
half-restored.

Then copy the files folder back.

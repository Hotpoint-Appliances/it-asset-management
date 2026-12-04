# Asset Lifecycle Flow

Reference document for the IT Asset Management System. Describes every state an asset can be
in and every transition between states, so implementation phases (see `skills/phase-*`) build
consistent, complete CRUD + workflow actions around it.

## States (`asset_statuses`)

| Status       | Meaning                                                    |
| ------------ | ---------------------------------------------------------- |
| `active`     | In use, assigned or in general circulation                 |
| `in_storage` | Not currently deployed (spare stock, unassigned)           |
| `reserved`   | Earmarked for a specific user/department, not deployed yet |
| `in_repair`  | Sent for maintenance/repair, temporarily unavailable       |
| `lost`       | Reported missing, unresolved                               |
| `stolen`     | Reported stolen, unresolved                                |
| `disposed`   | Terminal state — sold, scrapped, donated, or written off   |

## Lifecycle diagram

```
                    ┌─────────────┐
                    │   Created   │  (asset_tag assigned, initial status:
                    └──────┬──────┘   in_storage, or active if an owner is set)
                           │
                           ▼
                 ┌───────────────────┐
        ┌───────▶│      active       │◀────────┐
        │        └─────────┬─────────┘         │
        │                  │                    │
        │     location / department / owner     │
        │     change (each logged to            │
        │     asset_audit_log)                  │
        │                  │                    │
        │                  ▼                    │
        │        ┌───────────────────┐          │
        │        │    in_storage /   │          │
        │        │     reserved      │──────────┘
        │        └─────────┬─────────┘   (assigned → active)
        │                  │
        │      sent for repair
        │                  ▼
        │        ┌───────────────────┐
        └────────┤     in_repair     │
    repair complete└─────────┬───────┘
                              │
                    reported lost/stolen
                              ▼
                    ┌───────────────────┐
                    │   lost / stolen    │
                    └─────────┬─────────┘
                              │
                     recovered → active
                     unresolved → disposed
                              │
                              ▼
                    ┌───────────────────┐
                    │      disposed      │  (terminal — requires asset_disposals record)
                    └───────────────────┘
```

## Transition rules

1. **Creation** — an asset is created with a unique `asset_tag`, required fields (name,
   category, location, department, condition, status). `image_path` and owner fields are
   optional at creation. A `created` row is written to `asset_audit_log`. Default status is
   `in_storage` unless an **owner** (system user or free-text owner) is set at creation time, in
   which case `active`. Location is always required, so it can't be the trigger; owner-only was
   confirmed with the stakeholder in Phase 8. It's a form default only: the user can still pick
   any status except `disposed`, which create/edit reject (disposal needs its own record, rule 6).
   **Bulk creation** (Assets > Import, `lib/import/assetImport.ts`) applies the same rules per
   row from an Excel file: all rows or none in one transaction, each `created` audit row noted
   "Imported from <file>", and no assignment notifications.

2. **Assignment / transfer** — changing `location_id`, `department_id`, or
   `assigned_user_id`/`owner_name`/`owner_email` on an existing asset always writes a row to
   `asset_audit_log` with `action_type` = `location_change` / `department_change` /
   `owner_change`, storing old and new values. These three fields can change independently or
   together in one action.

3. **Condition change** — updating `condition_id` writes a `condition_change` row to
   `asset_audit_log` (old value → new value). No separate table; this is why the unified audit
   log was chosen over per-action mirror tables.

4. **Status change** — updating `status_id` writes a `status_change` row to `asset_audit_log`.
   Some status changes have side effects:
   - → `in_repair`: expect a corresponding `asset_maintenance` row (status `in_progress`).
   - → `lost` / `stolen`: require a `note` explaining the circumstances (enforced in app logic).
   - → `disposed`: **blocked** unless an `asset_disposals` row exists for the asset (created in
     the same transaction as the status change).

5. **Maintenance** — creating an `asset_maintenance` row does not by itself change asset
   status. A `repair` record moving to `in_progress` sets the asset to `in_repair` automatically,
   and finishing the last open repair restores the prior status (never automatically into
   lost/stolen/disposed). For `service` / `inspection` the app prompts instead: set `in_repair`
   on start, restore the prior status on `completed`.

6. **Disposal (terminal)** — requires: `disposal_date`, `disposal_method`, `approved_by`.
   On disposal: asset `status_id` → `disposed`, a `disposed` row is written to
   `asset_audit_log`, and the asset is excluded from active dashboards/reports by default
   (filtered on `status <> 'disposed'`, not on `deleted_at` — disposal is a state, not a
   delete). `deleted_at` (soft delete) is reserved for records created in error, not for
   normal disposal.

7. **Soft delete** — only used to correct data-entry mistakes (e.g., duplicate asset created
   by accident). Requires admin role. Never used for disposal, loss, or theft — those are
   statuses, and history must be preserved.

8. **Accessories** — each physical accessory is its own `accessories` row (migration 014): a
   type from the admin-managed `accessory_types` catalog, an auto-generated tag (`ACC-00001`),
   optional serial, status and condition (the asset lookups), vendor/invoice/purchase details,
   and `asset_id` while attached. **In stock** = unattached, `in_storage`, condition not
   `bad`/`worse`. An asset's accessories (shown grouped, "Charger × 2") can be set at creation,
   in the full edit form, or from the detail page's Accessories tab: a higher quantity takes the
   oldest items of that type from stock and sets them `active` (refused, with the count in
   stock, when there aren't enough); a lower one returns the most recently attached to stock
   (`in_storage`). Changes are **blocked** while the asset is `disposed`, `lost` or `stolen`
   (`lib/assetAccessories.ts`), checked against the status the save leaves the asset in, so
   recovering a lost asset and updating its kit in one edit works. Every add/remove/change
   writes an `accessory_added` / `accessory_removed` / `accessory_updated` row to
   `asset_audit_log` in the same transaction (`field_name = 'accessory'`, old/new values are
   display snapshots such as `Charger × 2`), and `attached` / `detached` rows to each item's
   `accessory_audit_log`. Transfers move accessories with the asset. A type with items on record
   can't be deleted, only retired (`is_active = false`).

## Out of scope for MVP (documented for future phases)

- Periodic physical stock-take / reconciliation audits (would need an `asset_stocktakes` table
  comparing expected vs. scanned assets).
- Depreciation schedule computation as a scheduled job (schema supports the inputs —
  `purchase_cost`, `depreciation_method`, `useful_life_months`, `salvage_value` — but computing
  and displaying a depreciation schedule is a reporting-phase feature, not core lifecycle).
  MVP reporting uses straight-line only (confirmed); declining-balance is deferred.
- Viewer self-service issue reporting (e.g. "this laptop is broken" flagged by a viewer without
  status-change permissions). Confirmed deferred — MVP relies on informal reporting to an
  asset_manager/admin, who then makes the condition/status/maintenance change directly.

import { InfoIcon } from "@phosphor-icons/react/ssr";

/** What an editor should know before saving the full edit form. Each point mirrors real
 * behaviour: the PATCH writes every field (lib/db/assets.ts updateAssetInternal), so a stale
 * form overwrites newer changes; voidIssueFormAfterAssetChange (lib/db/issueForms.ts) voids a
 * pending form; OWNER_FIELDS (lib/notifications/triggers.ts) decides what the owner is told. */
export function EditAssetNotice() {
  return (
    <aside
      aria-label="Before you edit"
      className="border-primary/30 bg-primary/5 flex gap-3 rounded-lg border p-3 text-sm"
    >
      <InfoIcon
        weight="bold"
        aria-hidden="true"
        className="text-primary mt-0.5 h-4 w-4 shrink-0"
      />
      <div className="min-w-0">
        <p>
          Saving replaces every detail with what this form shows. A field you
          empty is cleared.
        </p>
        <details className="group mt-1">
          <summary className="text-primary w-fit cursor-pointer font-medium hover:underline">
            What else to know before editing
          </summary>
          <ul className="text-muted-foreground mt-2 flex list-disc flex-col gap-1.5 pl-4">
            <li>
              If someone changed this asset after you opened this page, for
              example a transfer or a status change, saving puts back what this
              form shows. Reload the page first to see their changes.
            </li>
            <li>
              Changing the owner, department or condition, or marking the asset
              lost or stolen, voids an issue form that&apos;s still waiting for
              a signature.
            </li>
            <li>
              The owner is told about changes to the asset&apos;s details,
              location, department, status, condition and accessories, and both
              owners are told when it&apos;s reassigned. Procurement,
              depreciation and notes changes aren&apos;t sent to them.
            </li>
            <li>
              Every change is recorded in the asset&apos;s{" "}
              <strong className="text-foreground font-medium">Audit Log</strong>
              .
            </li>
          </ul>
        </details>
      </div>
    </aside>
  );
}

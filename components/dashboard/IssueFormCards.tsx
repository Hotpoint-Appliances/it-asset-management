import Link from "next/link";
import { CheckCircleIcon, WarningCircleIcon } from "@phosphor-icons/react/ssr";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { formatRelativeTime } from "@/lib/format";
import type {
  DisputedIssueFormItem,
  PendingIssueFormItem,
} from "@/types/dashboard";

const ROW_LINK =
  "hover:bg-muted/50 focus-visible:ring-ring -mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none";

function formHref(form: { assetId: string; id: string }) {
  return `/assets/${form.assetId}/issue-forms/${form.id}`;
}

/** "View all 12" under a list that shows only its first few rows. */
function ViewAll({ href, total }: { href: string; total: number }) {
  return (
    <Link
      href={href}
      className="text-primary focus-visible:ring-ring mt-2 self-start rounded-sm text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
    >
      View all {total.toLocaleString("en-KE")}
    </Link>
  );
}

/** Pending forms whose link still works, longest waiting first: who to chase. */
export function PendingFormsCard({
  items,
  total,
}: {
  items: PendingIssueFormItem[];
  total: number;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Waiting longest to sign</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col pt-0">
        {items.length === 0 ? (
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <CheckCircleIcon weight="bold" className="h-4 w-4" />
            No forms are waiting for a signature.
          </div>
        ) : (
          <ul className="divide-border flex flex-col divide-y">
            {items.map((form) => (
              <li key={form.id}>
                <Link href={formHref(form)} className={ROW_LINK}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {form.issuedToName}
                    </span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {form.formNumber} · {form.assetTag} · raised{" "}
                      {formatRelativeTime(form.createdAt)}
                      {form.reminderCount > 0 &&
                        ` · ${form.reminderCount} reminder${form.reminderCount === 1 ? "" : "s"}`}
                    </span>
                  </span>
                  {form.emailFailed && (
                    <Badge variant="danger" className="shrink-0">
                      Email failed
                    </Badge>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {total > items.length && (
          <ViewAll href="/issue-forms?status=pending" total={total} />
        )}
      </CardContent>
    </Card>
  );
}

/** Disputed forms nobody has replaced yet, newest first, with the recipient's reason. */
export function DisputedFormsCard({
  items,
  total,
}: {
  items: DisputedIssueFormItem[];
  total: number;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Open disputes</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col pt-0">
        {items.length === 0 ? (
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <CheckCircleIcon weight="bold" className="h-4 w-4" />
            No open disputes.
          </div>
        ) : (
          <ul className="divide-border flex flex-col divide-y">
            {items.map((form) => (
              <li key={form.id}>
                <Link href={formHref(form)} className={ROW_LINK}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {form.issuedToName}
                    </span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {form.formNumber} · {form.assetTag} · disputed{" "}
                      {formatRelativeTime(form.disputedAt)}
                    </span>
                    {form.disputeReason && (
                      <span className="text-muted-foreground mt-0.5 line-clamp-2 text-xs italic">
                        &ldquo;{form.disputeReason}&rdquo;
                      </span>
                    )}
                  </span>
                  <WarningCircleIcon
                    weight="bold"
                    className="text-destructive h-4 w-4 shrink-0"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {total > items.length && (
          <ViewAll href="/issue-forms?status=disputed" total={total} />
        )}
      </CardContent>
    </Card>
  );
}

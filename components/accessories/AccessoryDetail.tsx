"use client";

import * as React from "react";
import Link from "next/link";
import axios from "axios";
import {
  ClockCounterClockwiseIcon,
  PencilSimpleIcon,
  TrashIcon,
} from "@phosphor-icons/react/ssr";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { RefreshButton } from "@/components/shared/RefreshButton";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import { useUIStore } from "@/store";
import {
  conditionBadgeVariant,
  formatLookupName,
  statusBadgeVariant,
} from "@/lib/badgeVariants";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { apiErrorMessage } from "./AccessoryFields";
import type { AccessoryAuditEntry, AccessoryItem } from "@/types/accessory";

const FIELD_LABELS: Record<string, string> = {
  serial_number: "Serial number",
  status: "Status",
  condition: "Condition",
  vendor: "Vendor",
  invoice_number: "Invoice number",
  purchase_date: "Purchase date",
  purchase_cost: "Unit cost",
  warranty_expiry: "Warranty expiry",
  notes: "Notes",
};

function displayValue(field: string | null, value: string | null): string {
  if (value === null || value === "") return "none";
  if (field === "purchase_date" || field === "warranty_expiry")
    return formatDate(value);
  if (field === "purchase_cost") return formatCurrency(Number(value));
  return value;
}

/** One history row's headline. Attach and detach rows name the asset, linked while it exists. */
function Headline({ entry }: { entry: AccessoryAuditEntry }) {
  const asset =
    entry.assetId && entry.assetTag ? (
      <Link
        href={`/assets/${entry.assetId}?tab=accessories`}
        className="text-primary font-mono hover:underline"
      >
        {entry.assetTag}
      </Link>
    ) : (
      "an asset"
    );
  switch (entry.actionType) {
    case "created":
      return <>Received</>;
    case "attached":
      return <>Added to {asset}</>;
    case "detached":
      return <>Removed from {asset}</>;
    case "deleted":
      return <>Deleted</>;
    case "updated": {
      const field = entry.fieldName ?? "";
      const label = FIELD_LABELS[field] ?? formatLookupName(field);
      if (field === "notes") return <>Notes changed</>;
      return (
        <>
          {label}: {displayValue(field, entry.oldValue)} →{" "}
          {displayValue(field, entry.newValue)}
        </>
      );
    }
    default:
      return <>{formatLookupName(entry.actionType)}</>;
  }
}

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm break-words">
        {children == null || children === false || children === ""
          ? "N/A"
          : children}
      </dd>
    </div>
  );
}

export function AccessoryDetail({
  item,
  history,
  isAdmin,
}: {
  item: AccessoryItem;
  history: AccessoryAuditEntry[];
  isAdmin: boolean;
}) {
  const router = useRouteLoadingRouter();
  const addToast = useUIStore((s) => s.addToast);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      await axios.delete(`/api/accessories/${item.id}`);
      router.pushFresh("/accessories", () =>
        addToast({ title: `${item.tag} deleted`, variant: "success" }),
      );
    } catch (err) {
      addToast({
        title: `Could not delete ${item.tag}`,
        description: apiErrorMessage(err),
        variant: "error",
      });
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-3 p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-muted-foreground font-mono text-xs">
                {item.tag}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight break-words">
                {item.typeName}
              </h1>
              {item.serialNumber && (
                <p className="text-muted-foreground font-mono text-sm break-all">
                  S/N {item.serialNumber}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <RefreshButton />
              <Button variant="outline" asChild>
                <Link href={`/accessories/${item.id}/edit`}>
                  <PencilSimpleIcon weight="bold" className="h-4 w-4" />
                  Edit
                </Link>
              </Button>
              {isAdmin && !item.assetId && (
                <Button
                  variant="outline"
                  onClick={() => setConfirmDelete(true)}
                  className="text-destructive hover:text-destructive"
                >
                  <TrashIcon weight="bold" className="h-4 w-4" />
                  Delete
                </Button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={statusBadgeVariant(item.statusName)}>
              {formatLookupName(item.statusName)}
            </Badge>
            <Badge variant={conditionBadgeVariant(item.conditionName)}>
              {formatLookupName(item.conditionName)}
            </Badge>
            {item.inStock && <Badge variant="outline">In stock</Badge>}
          </div>
          <p className="text-sm">
            {item.assetId ? (
              <>
                On{" "}
                <Link
                  href={`/assets/${item.assetId}?tab=accessories`}
                  className="text-primary font-medium hover:underline"
                >
                  <span className="font-mono">{item.assetTag}</span>
                  {item.assetName && ` · ${item.assetName}`}
                </Link>
                {item.attachedAt && ` since ${formatDate(item.attachedAt)}`}
              </>
            ) : item.inStock ? (
              "In stock: ready to add to an asset."
            ) : (
              <span className="text-muted-foreground">
                Not on an asset, and not available to add: only items in storage
                and not in bad or worse condition can be added.
              </span>
            )}
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Purchase</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <Detail label="Vendor">{item.vendorName}</Detail>
              <Detail label="Invoice number">{item.invoiceNumber}</Detail>
              <Detail label="Purchase date">
                {item.purchaseDate && formatDate(item.purchaseDate)}
              </Detail>
              <Detail label="Unit cost">
                {item.purchaseCost !== null &&
                  formatCurrency(item.purchaseCost)}
              </Detail>
              <Detail label="Warranty expiry">
                {item.warrantyExpiry && formatDate(item.warrantyExpiry)}
              </Detail>
              <Detail label="Received">
                {formatDate(item.createdAt)} by {item.createdByName}
              </Detail>
              {item.notes && (
                <div className="sm:col-span-2 lg:col-span-1">
                  <Detail label="Notes">
                    <span className="whitespace-pre-line">{item.notes}</span>
                  </Detail>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">History</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {history.length === 0 ? (
              <EmptyState
                icon={ClockCounterClockwiseIcon}
                title="No history yet"
                description="Changes to this accessory will appear here."
              />
            ) : (
              <ol className="flex flex-col gap-3">
                {history.map((entry) => (
                  <li
                    key={entry.id}
                    className="border-border flex flex-col gap-1 rounded-lg border p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium break-words">
                        <Headline entry={entry} />
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {formatDateTime(entry.performedAt)}
                      </span>
                    </div>
                    <span className="text-muted-foreground text-xs">
                      by {entry.performedByName}
                    </span>
                    {entry.actionType === "updated" &&
                    entry.fieldName === "notes"
                      ? entry.newValue && (
                          <p className="whitespace-pre-line">
                            {entry.newValue}
                          </p>
                        )
                      : entry.note && <p>{entry.note}</p>}
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={(open) => !open && setConfirmDelete(false)}
        title={`Delete ${item.tag}?`}
        description={
          <>
            For an accessory received by mistake. It leaves the list and stock;
            its history is kept. To record one that&apos;s gone, change its
            status instead (e.g. lost or disposed).
          </>
        }
        confirmLabel="Delete"
        submittingLabel="Deleting…"
        onConfirm={handleDelete}
        submitting={deleting}
        destructive
      />
    </div>
  );
}

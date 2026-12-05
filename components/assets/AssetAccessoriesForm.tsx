"use client";

import * as React from "react";
import Link from "next/link";
import axios from "axios";
import { PlugIcon, PlusIcon, XIcon } from "@phosphor-icons/react/ssr";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { EmptyState } from "@/components/shared/EmptyState";
import { ConfirmSummary, useConfirm } from "@/components/shared/ConfirmDialog";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import { conditionBadgeVariant, formatLookupName } from "@/lib/badgeVariants";
import { useUIStore } from "@/store";
import {
  Field,
  FormSection,
  apiErrorMessage,
} from "@/components/accessories/AccessoryFields";
import type { AttachedAccessory } from "@/types/accessory";

const describe = (items: AttachedAccessory[]) =>
  items.map((i) => `${i.tag} ${i.typeName}`).join(", ");

/** /assets/[id]/accessories/edit: the asset's items, each removable, plus specific items to add
 * from stock (type, then tag, the oldest preselected). An item taken off here can be added back
 * before saving. Saving sends the whole list; the server returns removed items to stock. */
export function AssetAccessoriesForm({
  assetId,
  attached,
  stock,
}: {
  assetId: string;
  attached: AttachedAccessory[];
  /** In-stock items of active types, by type then oldest first. */
  stock: AttachedAccessory[];
}) {
  const router = useRouteLoadingRouter();
  const addToast = useUIStore((s) => s.addToast);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [selected, setSelected] = React.useState(attached);
  const [typeId, setTypeId] = React.useState("");
  const [itemId, setItemId] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const selectedIds = new Set(selected.map((i) => i.id));
  const originalIds = new Set(attached.map((i) => i.id));
  // Items taken off this asset are offered again, so a removal can be undone before saving.
  const available = [
    ...attached.filter((i) => !selectedIds.has(i.id)),
    ...stock.filter((i) => !selectedIds.has(i.id)),
  ];
  const types: { id: number; name: string; count: number }[] = [];
  for (const item of available) {
    const type = types.find((t) => t.id === item.typeId);
    if (type) type.count++;
    else types.push({ id: item.typeId, name: item.typeName, count: 1 });
  }
  const ofType = available
    .filter((i) => String(i.typeId) === typeId)
    .sort(
      (a, b) =>
        // This asset's own items first (undoing a removal), then stock oldest first.
        Number(originalIds.has(b.id)) - Number(originalIds.has(a.id)),
    );
  const adding = selected.filter((i) => !originalIds.has(i.id));
  const removing = attached.filter((i) => !selectedIds.has(i.id));
  const changed = adding.length + removing.length > 0;

  function chooseType(value: string) {
    setTypeId(value);
    const first = available
      .filter((i) => String(i.typeId) === value)
      .sort(
        (a, b) => Number(originalIds.has(b.id)) - Number(originalIds.has(a.id)),
      )[0];
    setItemId(first?.id ?? "");
  }

  function add() {
    const item = available.find((i) => i.id === itemId);
    if (!item) return;
    setSelected((s) => [...s, item]);
    setError(null);
    // Move on to the next one of the same type, if any is left.
    const next = ofType.find((i) => i.id !== item.id);
    if (next) setItemId(next.id);
    else {
      setTypeId("");
      setItemId("");
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!changed) return;
    const rows: [string, string][] = [];
    if (adding.length) rows.push(["Adding", describe(adding)]);
    if (removing.length) rows.push(["Back to stock", describe(removing)]);
    const ok = await confirm({
      title: "Save accessories?",
      description: <ConfirmSummary rows={rows} />,
      confirmLabel: "Save accessories",
    });
    if (!ok) return;
    setSubmitting(true);
    setError(null);
    try {
      await axios.put(`/api/assets/${assetId}/accessories`, {
        itemIds: selected.map((i) => i.id),
      });
      router.pushFresh(`/assets/${assetId}?tab=accessories`, () =>
        addToast({ title: "Accessories updated", variant: "success" }),
      );
    } catch (err) {
      setError(apiErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <FormSection title={`On this asset (${selected.length})`}>
        {selected.length === 0 ? (
          <EmptyState
            icon={PlugIcon}
            title="No accessories"
            description="Add items from stock below."
          />
        ) : (
          <ul className="border-border divide-border divide-y rounded-lg border">
            {selected.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-3 px-3 py-2 sm:px-4"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono text-sm">{item.tag}</span>
                    <span className="text-sm font-medium">{item.typeName}</span>
                    {!originalIds.has(item.id) && (
                      <Badge variant="outline">Adding</Badge>
                    )}
                  </span>
                  <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    {item.serialNumber ? (
                      <span className="font-mono break-all">
                        S/N {item.serialNumber}
                      </span>
                    ) : (
                      <span>No serial</span>
                    )}
                    <Badge variant={conditionBadgeVariant(item.conditionName)}>
                      {formatLookupName(item.conditionName)}
                    </Badge>
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${item.tag}`}
                  onClick={() => {
                    setSelected((s) => s.filter((i) => i.id !== item.id));
                    setError(null);
                  }}
                >
                  <XIcon weight="bold" className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {removing.length > 0 && (
          <p className="text-muted-foreground text-xs">
            Back to stock when you save: {describe(removing)}.
          </p>
        )}
      </FormSection>

      <FormSection title="Add from stock">
        {types.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nothing is in stock.{" "}
            <Link
              href="/accessories/receive"
              className="text-primary underline"
            >
              Receive stock
            </Link>{" "}
            to add more.
          </p>
        ) : (
          <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
            <Field label="Type" htmlFor="add-accessory-type">
              <Select
                id="add-accessory-type"
                value={typeId}
                onChange={(e) => chooseType(e.target.value)}
              >
                <option value="" disabled>
                  Select a type
                </option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {`${t.name} (${t.count} available)`}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Item" htmlFor="add-accessory-item">
              {/* Remounted per type: its options and preselected value change together, which
                  the Radix select otherwise resets to blank. */}
              <Select
                key={`${typeId}-${ofType.length}`}
                id="add-accessory-item"
                value={itemId}
                disabled={!typeId}
                onChange={(e) => setItemId(e.target.value)}
              >
                {!typeId && <option value="">Choose a type first</option>}
                {ofType.map((i) => (
                  <option key={i.id} value={i.id}>
                    {[
                      i.tag,
                      i.serialNumber ? `S/N ${i.serialNumber}` : null,
                      formatLookupName(i.conditionName),
                      originalIds.has(i.id) ? "was on this asset" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </option>
                ))}
              </Select>
            </Field>
            <Button
              type="button"
              variant="outline"
              disabled={!itemId}
              onClick={add}
            >
              <PlusIcon weight="bold" className="h-4 w-4" />
              Add
            </Button>
          </div>
        )}
      </FormSection>

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting} disabled={!changed}>
          {submitting ? "Saving…" : "Save accessories"}
        </Button>
      </div>
      {confirmDialog}
    </form>
  );
}

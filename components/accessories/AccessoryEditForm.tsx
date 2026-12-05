"use client";

import * as React from "react";
import axios from "axios";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useFieldErrors } from "@/lib/hooks/useFieldErrors";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import { useUIStore } from "@/store";
import { formatLookupName } from "@/lib/badgeVariants";
import {
  ConditionField,
  Field,
  FormSection,
  PurchaseFields,
  apiErrorMessage,
  invalidCost,
  purchasePayload,
  type LookupOption,
  type PurchaseState,
} from "./AccessoryFields";
import type { AccessoryItem } from "@/types/accessory";

function stateFrom(item: AccessoryItem): PurchaseState & {
  serialNumber: string;
  statusId: string;
} {
  return {
    serialNumber: item.serialNumber ?? "",
    statusId: String(item.statusId),
    conditionId: String(item.conditionId),
    vendorId: item.vendorId ? String(item.vendorId) : "",
    invoiceNumber: item.invoiceNumber ?? "",
    purchaseDate: item.purchaseDate ?? "",
    purchaseCost: item.purchaseCost === null ? "" : String(item.purchaseCost),
    warrantyExpiry: item.warrantyExpiry ?? "",
    notes: item.notes ?? "",
  };
}

/** Edit one item (/accessories/[id]/edit). While it's on an asset its status follows the
 * asset, so the field is locked; unattached it can be anything but Active (active means
 * attached). */
export function AccessoryEditForm({
  item,
  statuses,
  conditions,
  vendors,
}: {
  item: AccessoryItem;
  statuses: LookupOption[];
  conditions: LookupOption[];
  vendors: LookupOption[];
}) {
  const router = useRouteLoadingRouter();
  const addToast = useUIStore((s) => s.addToast);
  const fields = useFieldErrors<"purchaseCost">();
  const [state, setState] = React.useState(() => stateFrom(item));
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const attached = item.assetId !== null;
  const statusOptions = attached
    ? statuses.filter((s) => s.id === item.statusId)
    : statuses.filter((s) => s.name !== "active");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ok = fields.validate(
      {
        purchaseCost:
          invalidCost(state.purchaseCost) &&
          "Enter an amount of 0 or more, or leave it blank.",
      },
      e.currentTarget,
    );
    if (!ok) return;
    setSubmitting(true);
    setError(null);
    try {
      await axios.patch(`/api/accessories/${item.id}`, {
        serialNumber: state.serialNumber.trim() || null,
        statusId: Number(state.statusId),
        ...purchasePayload(state),
      });
      router.pushFresh(`/accessories/${item.id}`, () =>
        addToast({ title: `${item.tag} updated`, variant: "success" }),
      );
    } catch (err) {
      setError(apiErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <FormSection title="Item">
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
          <Field label="Serial number" htmlFor="accessory-serial">
            <Input
              id="accessory-serial"
              maxLength={100}
              value={state.serialNumber}
              onChange={(e) =>
                setState((s) => ({ ...s, serialNumber: e.target.value }))
              }
              className="font-mono"
            />
          </Field>
          <Field
            label="Status"
            htmlFor="accessory-item-status"
            required
            hintId="accessory-item-status-hint"
            hint={
              attached
                ? `Follows ${item.assetTag}. Remove it from the asset to change it here.`
                : "To make it active, add it to an asset."
            }
          >
            <Select
              id="accessory-item-status"
              aria-describedby="accessory-item-status-hint"
              value={state.statusId}
              disabled={attached}
              onChange={(e) =>
                setState((s) => ({ ...s, statusId: e.target.value }))
              }
            >
              {statusOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatLookupName(s.name)}
                </option>
              ))}
            </Select>
          </Field>
          <ConditionField
            id="accessory-condition"
            value={state.conditionId}
            onChange={(conditionId) => setState((s) => ({ ...s, conditionId }))}
            conditions={conditions}
          />
        </div>
      </FormSection>
      <FormSection title="Purchase">
        <PurchaseFields
          idPrefix="accessory-edit"
          state={state}
          onChange={(patch) => setState((s) => ({ ...s, ...patch }))}
          vendors={vendors}
          costError={fields.errors.purchaseCost}
          costErrorId={fields.errorId("purchaseCost")}
          costInvalidProps={fields.invalid("purchaseCost")}
          onCostInput={() => fields.clear("purchaseCost")}
        />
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
        <Button type="submit" loading={submitting}>
          {submitting ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

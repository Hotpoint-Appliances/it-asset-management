"use client";

import * as React from "react";
import axios from "axios";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { ConfirmSummary, useConfirm } from "@/components/shared/ConfirmDialog";
import { useFieldErrors } from "@/lib/hooks/useFieldErrors";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import { useUIStore } from "@/store";
import { formatCurrency, formatDate } from "@/lib/format";
import { MAX_RECEIVE_QUANTITY } from "@/lib/validation/accessories";
import {
  ConditionField,
  Field,
  FormSection as Section,
  PurchaseFields,
  TEXTAREA_CLASS,
  apiErrorMessage,
  invalidCost,
  purchasePayload,
  type LookupOption,
  type PurchaseState,
} from "./AccessoryFields";
import type { AccessoryType } from "@/types/accessory";

function emptyPurchase(conditions: LookupOption[]): PurchaseState {
  const good = conditions.find((c) => c.name === "good") ?? conditions[0];
  return {
    conditionId: good ? String(good.id) : "",
    vendorId: "",
    invoiceNumber: "",
    purchaseDate: "",
    purchaseCost: "",
    warrantyExpiry: "",
    notes: "",
  };
}

/** Serials typed one per line (or pasted from a sheet column); blank lines are skipped. */
function parseSerials(text: string): string[] {
  return text
    .split(/[\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Receive stock: one delivery of one accessory type becomes `quantity` items, each with its
 * own tag, sharing the vendor, invoice and purchase details. */
export function ReceiveStockForm({
  types,
  conditions,
  vendors,
  defaultTypeId,
}: {
  /** Active types only: a retired type can't be received. */
  types: AccessoryType[];
  conditions: LookupOption[];
  vendors: LookupOption[];
  defaultTypeId?: number | null;
}) {
  const router = useRouteLoadingRouter();
  const addToast = useUIStore((s) => s.addToast);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const fields = useFieldErrors<
    "typeId" | "quantity" | "serials" | "purchaseCost"
  >();
  const [typeId, setTypeId] = React.useState(
    defaultTypeId ? String(defaultTypeId) : "",
  );
  const [quantity, setQuantity] = React.useState("1");
  const [serials, setSerials] = React.useState("");
  const [purchase, setPurchase] = React.useState(() =>
    emptyPurchase(conditions),
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const serialList = parseSerials(serials);
  const count = Number(quantity);
  const type = types.find((t) => String(t.id) === typeId);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const lower = serialList.map((s) => s.toLowerCase());
    const duplicate = serialList.find((_, i) => lower.indexOf(lower[i]) !== i);
    const quantityOk =
      Number.isInteger(count) && count >= 1 && count <= MAX_RECEIVE_QUANTITY;
    const ok = fields.validate(
      {
        typeId: !typeId && "Select an accessory type.",
        quantity:
          !quantityOk &&
          `Enter a whole number from 1 to ${MAX_RECEIVE_QUANTITY}.`,
        serials:
          (duplicate && `${duplicate} is listed twice.`) ||
          (quantityOk &&
            serialList.length > count &&
            `${serialList.length} serial numbers for ${count} item${count === 1 ? "" : "s"}. Enter one per item, or raise the quantity.`),
        purchaseCost:
          invalidCost(purchase.purchaseCost) &&
          "Enter an amount of 0 or more, or leave it blank.",
      },
      e.currentTarget,
    );
    if (!ok || !type) return;

    const payload = {
      typeId: type.id,
      quantity: count,
      serialNumbers: serialList,
      ...purchasePayload(purchase),
    };
    const vendor = vendors.find((v) => v.id === payload.vendorId);
    const confirmed = await confirm({
      title: `Receive ${count} × ${type.name}?`,
      description: (
        <ConfirmSummary
          rows={[
            ["Type", type.name],
            ["Quantity", String(count)],
            [
              "Serial numbers",
              serialList.length ? `${serialList.length} of ${count}` : "None",
            ],
            ["Vendor", vendor?.name],
            ["Invoice number", payload.invoiceNumber],
            [
              "Purchase date",
              payload.purchaseDate ? formatDate(payload.purchaseDate) : null,
            ],
            [
              "Unit cost",
              payload.purchaseCost !== null
                ? formatCurrency(payload.purchaseCost)
                : null,
            ],
          ]}
        />
      ),
      confirmLabel: "Receive stock",
    });
    if (!confirmed) return;

    setSubmitting(true);
    setError(null);
    try {
      const { data } = await axios.post<{ items: { tag: string }[] }>(
        "/api/accessories",
        payload,
      );
      const tags = data.items.map((i) => i.tag);
      // The list, filtered to the type, shows the new items first.
      router.pushFresh(`/accessories?type=${type.id}`, () =>
        addToast({
          title: `Received ${tags.length} × ${type.name}`,
          description:
            tags.length === 1
              ? tags[0]
              : `${tags[0]} to ${tags[tags.length - 1]}`,
          variant: "success",
        }),
      );
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <Section title="Delivery">
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-[1fr_10rem]">
          <Field
            label="Accessory type"
            htmlFor="receive-type"
            required
            error={fields.errors.typeId}
            errorId={fields.errorId("typeId")}
            hint={
              type &&
              `${type.inStock} in stock now${type.reorderLevel !== null ? `, reorder at ${type.reorderLevel}` : ""}.`
            }
          >
            <Select
              id="receive-type"
              {...fields.invalid("typeId")}
              value={typeId}
              onChange={(e) => {
                setTypeId(e.target.value);
                fields.clear("typeId");
              }}
            >
              <option value="">Select a type</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Quantity"
            htmlFor="receive-quantity"
            required
            error={fields.errors.quantity}
            errorId={fields.errorId("quantity")}
          >
            <Input
              id="receive-quantity"
              {...fields.invalid("quantity")}
              onInput={() => fields.clear("quantity")}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_RECEIVE_QUANTITY}
              step={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
          <ConditionField
            id="receive-condition"
            value={purchase.conditionId}
            onChange={(conditionId) =>
              setPurchase((s) => ({ ...s, conditionId }))
            }
            conditions={conditions}
          />
        </div>
        <Field
          label="Serial numbers"
          htmlFor="receive-serials"
          error={fields.errors.serials}
          errorId={fields.errorId("serials")}
          hintId="receive-serials-hint"
          hint={
            serialList.length > 0
              ? `${serialList.length} entered, one per item in tag order. Items without one have no serial.`
              : "Optional. One per line, in the order you want them tagged."
          }
        >
          <textarea
            id="receive-serials"
            rows={3}
            {...fields.invalid("serials")}
            aria-describedby={
              fields.errors.serials
                ? `${fields.errorId("serials")} receive-serials-hint`
                : "receive-serials-hint"
            }
            onInput={() => fields.clear("serials")}
            value={serials}
            onChange={(e) => setSerials(e.target.value)}
            className={`${TEXTAREA_CLASS} font-mono`}
          />
        </Field>
      </Section>
      <Section title="Purchase">
        <PurchaseFields
          idPrefix="receive"
          state={purchase}
          onChange={(patch) => setPurchase((s) => ({ ...s, ...patch }))}
          vendors={vendors}
          costError={fields.errors.purchaseCost}
          costErrorId={fields.errorId("purchaseCost")}
          costInvalidProps={fields.invalid("purchaseCost")}
          onCostInput={() => fields.clear("purchaseCost")}
        />
      </Section>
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
          {submitting ? "Receiving…" : "Receive stock"}
        </Button>
      </div>
      {confirmDialog}
    </form>
  );
}

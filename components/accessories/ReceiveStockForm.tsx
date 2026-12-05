"use client";

import * as React from "react";
import axios from "axios";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PillInput } from "@/components/ui/PillInput";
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

/** The server's limit on one serial number. */
const MAX_SERIAL_LENGTH = 100;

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
  const [serialList, setSerialList] = React.useState<string[]>([]);
  /** A value refused as a duplicate while typing; separate from submit errors. */
  const [duplicateNotice, setDuplicateNotice] = React.useState<string | null>(
    null,
  );
  const [purchase, setPurchase] = React.useState(() =>
    emptyPurchase(conditions),
  );
  /** A serial the server found on another accessory, marked until it's removed or edited. */
  const [taken, setTaken] = React.useState<{
    serial: string;
    message: string;
  } | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const count = Number(quantity);
  const quantityValid =
    Number.isInteger(count) && count >= 1 && count <= MAX_RECEIVE_QUANTITY;
  const takenListed =
    taken !== null &&
    serialList.some((s) => s.toLowerCase() === taken.serial.toLowerCase());
  const serialsError =
    fields.errors.serials ??
    duplicateNotice ??
    (takenListed ? taken.message : undefined);
  /** Pills past the quantity, or over the length limit, are marked in red. */
  const serialInvalid = (value: string, index: number) =>
    value.length > MAX_SERIAL_LENGTH ||
    (quantityValid && index >= count) ||
    value.toLowerCase() === taken?.serial.toLowerCase();
  const type = types.find((t) => String(t.id) === typeId);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const tooLong = serialList.find((s) => s.length > MAX_SERIAL_LENGTH);
    const ok = fields.validate(
      {
        typeId: !typeId && "Select an accessory type.",
        quantity:
          !quantityValid &&
          `Enter a whole number from 1 to ${MAX_RECEIVE_QUANTITY}.`,
        serials:
          (tooLong &&
            `${tooLong.slice(0, 20)}… is longer than ${MAX_SERIAL_LENGTH} characters.`) ||
          (quantityValid &&
            serialList.length > count &&
            `${serialList.length} serial numbers for ${count} item${count === 1 ? "" : "s"}. Remove ${serialList.length - count}, or raise the quantity.`),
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
      const serial =
        axios.isAxiosError(err) &&
        typeof err.response?.data?.serial === "string"
          ? err.response.data.serial
          : null;
      if (serial) {
        // Shown under the field, beside the red pill, rather than at the foot of the form.
        setTaken({ serial, message: apiErrorMessage(err) });
        document.getElementById("receive-serials")?.focus();
      } else setError(apiErrorMessage(err));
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
          error={serialsError}
          errorId={fields.errorId("serials")}
          hintId="receive-serials-hint"
          hint={
            quantityValid && serialList.length > count
              ? `${serialList.length} entered for ${count} item${count === 1 ? "" : "s"}. The extra ones are in red.`
              : serialList.length > 0
                ? `${serialList.length}${quantityValid ? ` of ${count}` : ""} entered. They go to the new items in tag order; items without one have no serial.`
                : "Optional. Press Enter after each one, scan them, or paste a column. They go to the new items in tag order."
          }
        >
          <PillInput
            id="receive-serials"
            itemLabel="serial"
            numbered
            values={serialList}
            onChange={(next) => {
              // The duplicate notice stays while adding more, so it isn't missed; it goes once a
              // pill is removed or edited.
              if (next.length < serialList.length) setDuplicateNotice(null);
              setSerialList(next);
              fields.clear("serials");
            }}
            onDuplicate={(refused) =>
              setDuplicateNotice(
                `${refused.join(", ")} ${refused.length === 1 ? "is" : "are"} already in the list.`,
              )
            }
            isInvalid={serialInvalid}
            aria-invalid={serialsError ? true : undefined}
            aria-describedby={
              serialsError
                ? `${fields.errorId("serials")} receive-serials-hint`
                : "receive-serials-hint"
            }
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

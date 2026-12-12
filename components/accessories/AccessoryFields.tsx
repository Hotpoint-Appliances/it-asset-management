"use client";

import * as React from "react";
import axios from "axios";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { FieldError } from "@/components/shared/FieldError";
import { WarrantyFields } from "@/components/shared/WarrantyFields";
import { RequiredMark } from "@/components/shared/RequiredMark";
import { formatLookupName } from "@/lib/badgeVariants";
import { todayIso } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface LookupOption {
  id: number;
  name: string;
}

/** The vendor, invoice and purchase fields Receive stock and Edit share, as form strings. */
export interface PurchaseState {
  conditionId: string;
  vendorId: string;
  invoiceNumber: string;
  purchaseDate: string;
  purchaseCost: string;
  warrantyExpiry: string;
  notes: string;
}

export function purchasePayload(state: PurchaseState) {
  const text = (v: string) => (v.trim() === "" ? null : v.trim());
  return {
    conditionId: Number(state.conditionId),
    vendorId: state.vendorId ? Number(state.vendorId) : null,
    invoiceNumber: text(state.invoiceNumber),
    purchaseDate: text(state.purchaseDate),
    purchaseCost:
      state.purchaseCost.trim() === "" ? null : Number(state.purchaseCost),
    warrantyExpiry: text(state.warrantyExpiry),
    notes: text(state.notes),
  };
}

/** A cost that's not blank must be a number, 0 or more. */
export function invalidCost(value: string): boolean {
  return value.trim() !== "" && !(Number(value) >= 0);
}

export function apiErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err) && err.response?.data?.error)
    return err.response.data.error;
  return "Something went wrong. Please try again.";
}

export const TEXTAREA_CLASS =
  "border-border bg-background focus-visible:ring-ring placeholder:text-muted-foreground flex w-full rounded-lg border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none";

/** A titled block of a page form, its fields in a rounded card like the asset form's sections. */
export function FormSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold tracking-wide uppercase">{title}</h2>
      <div className="border-border bg-muted/30 flex flex-col gap-4 rounded-xl border p-4 sm:p-5">
        {children}
      </div>
    </section>
  );
}

export function Field({
  label,
  htmlFor,
  required,
  hint,
  hintId,
  error,
  errorId,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  hint?: React.ReactNode;
  hintId?: string;
  error?: string;
  errorId?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
        {required && <RequiredMark />}
      </label>
      {children}
      {errorId && <FieldError id={errorId} message={error} />}
      {hint && (
        <p id={hintId} className="text-muted-foreground text-xs">
          {hint}
        </p>
      )}
    </div>
  );
}

/** The item's condition. Kept with the item's own fields, not the purchase ones. */
export function ConditionField({
  id,
  value,
  onChange,
  conditions,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  conditions: LookupOption[];
}) {
  return (
    <Field label="Condition" htmlFor={id} required>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {conditions.map((c) => (
          <option key={c.id} value={c.id}>
            {formatLookupName(c.name)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Vendor, invoice, purchase date, unit cost, warranty and notes. */
export function PurchaseFields({
  idPrefix,
  state,
  onChange,
  vendors,
  costError,
  costErrorId,
  costInvalidProps,
  onCostInput,
}: {
  idPrefix: string;
  state: PurchaseState;
  onChange: (patch: Partial<PurchaseState>) => void;
  vendors: LookupOption[];
  costError?: string;
  costErrorId: string;
  costInvalidProps: Record<string, unknown>;
  onCostInput: () => void;
}) {
  // Stable, so WarrantyFields' sync effect doesn't re-run on every render.
  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => {
    onChangeRef.current = onChange;
  });
  const setWarrantyExpiry = React.useCallback(
    (warrantyExpiry: string) => onChangeRef.current({ warrantyExpiry }),
    [],
  );
  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Vendor" htmlFor={`${idPrefix}-vendor`}>
          <Select
            id={`${idPrefix}-vendor`}
            value={state.vendorId}
            onChange={(e) => onChange({ vendorId: e.target.value })}
          >
            <option value="">None</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Invoice number" htmlFor={`${idPrefix}-invoice`}>
          <Input
            id={`${idPrefix}-invoice`}
            maxLength={100}
            value={state.invoiceNumber}
            onChange={(e) => onChange({ invoiceNumber: e.target.value })}
          />
        </Field>
        <Field label="Purchase date" htmlFor={`${idPrefix}-purchase-date`}>
          <DatePicker
            id={`${idPrefix}-purchase-date`}
            value={state.purchaseDate}
            max={todayIso()}
            onChange={(v) => onChange({ purchaseDate: v })}
            placeholder="No date"
          />
        </Field>
        <Field
          label="Unit cost (KES)"
          htmlFor={`${idPrefix}-cost`}
          error={costError}
          errorId={costErrorId}
        >
          <Input
            id={`${idPrefix}-cost`}
            {...costInvalidProps}
            onInput={onCostInput}
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={state.purchaseCost}
            onChange={(e) => onChange({ purchaseCost: e.target.value })}
          />
        </Field>
        <WarrantyFields
          idPrefix={idPrefix}
          purchaseDate={state.purchaseDate}
          value={state.warrantyExpiry}
          onChange={setWarrantyExpiry}
        />
      </div>
      <Field label="Notes" htmlFor={`${idPrefix}-notes`}>
        <textarea
          id={`${idPrefix}-notes`}
          rows={2}
          maxLength={2000}
          value={state.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
          className={TEXTAREA_CLASS}
        />
      </Field>
    </>
  );
}

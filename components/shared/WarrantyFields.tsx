"use client";

import * as React from "react";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import {
  WARRANTY_MAX_MONTHS,
  WARRANTY_PRESET_MONTHS,
  addMonths,
  inferWarrantyMonths,
  warrantyMonthsLabel,
} from "@/lib/warranty";

const MANUAL = "manual";
const CUSTOM = "custom";

type Unit = "months" | "years";

interface PeriodState {
  /** MANUAL, CUSTOM or a preset's months as a string. */
  choice: string;
  amount: string;
  unit: Unit;
}

/** What an existing record's period was: a preset, a custom number of months or years, or
 * manual when the saved expiry isn't a whole number of months after the purchase date. */
function initialPeriod(purchaseDate: string, expiry: string): PeriodState {
  const months = inferWarrantyMonths(purchaseDate, expiry);
  if (months == null) return { choice: MANUAL, amount: "", unit: "months" };
  if ((WARRANTY_PRESET_MONTHS as readonly number[]).includes(months))
    return { choice: String(months), amount: "", unit: "months" };
  return months % 12 === 0
    ? { choice: CUSTOM, amount: String(months / 12), unit: "years" }
    : { choice: CUSTOM, amount: String(months), unit: "months" };
}

/** The chosen period in months, null for manual, NaN for a custom amount that isn't valid. */
function periodMonths(period: PeriodState): number | null {
  if (period.choice === MANUAL) return null;
  if (period.choice !== CUSTOM) return Number(period.choice);
  const amount = Number(period.amount);
  const months = period.unit === "years" ? amount * 12 : amount;
  return period.amount.trim() !== "" &&
    Number.isInteger(months) &&
    months >= 1 &&
    months <= WARRANTY_MAX_MONTHS
    ? months
    : NaN;
}

/** "Warranty period" and "Warranty expiry", side by side in the parent's two-column grid. A
 * period makes the expiry read-only, calculated from the purchase date; "Enter date manually"
 * keeps the plain date picker. The period is a form aid only: the parent stores just the
 * expiry `value`, and the period is worked out again from the dates when the form reopens. */
export function WarrantyFields({
  idPrefix,
  purchaseDate,
  value,
  onChange,
}: {
  idPrefix: string;
  /** "YYYY-MM-DD" or "". */
  purchaseDate: string;
  /** The warranty expiry, "YYYY-MM-DD" or "". */
  value: string;
  onChange: (expiry: string) => void;
}) {
  const [period, setPeriod] = React.useState(() =>
    initialPeriod(purchaseDate, value),
  );
  const months = periodMonths(period);
  const calculated =
    months == null
      ? null
      : Number.isNaN(months) || !purchaseDate
        ? ""
        : addMonths(purchaseDate, months);

  // Keeps the stored expiry in step with the period and the purchase date, which the parent
  // owns and can change at any time.
  React.useEffect(() => {
    if (calculated != null && calculated !== value) onChange(calculated);
  }, [calculated, value, onChange]);

  const periodId = `${idPrefix}-warranty-period`;
  const expiryId = `${idPrefix}-warranty-expiry`;
  const hintId = `${idPrefix}-warranty-hint`;
  const update = (patch: Partial<PeriodState>) =>
    setPeriod((p) => ({ ...p, ...patch }));

  let hint: string | null = null;
  if (months != null) {
    if (Number.isNaN(months))
      hint = `Enter a whole number of months (up to ${WARRANTY_MAX_MONTHS}) or years.`;
    else if (!purchaseDate)
      hint = "Set a purchase date to calculate the expiry.";
    else
      hint = `Calculated: purchase date plus ${warrantyMonthsLabel(months)}.`;
  }

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={periodId} className="text-sm font-medium">
          Warranty period
        </label>
        <Select
          id={periodId}
          value={period.choice}
          aria-describedby={hint ? hintId : undefined}
          searchable={false}
          onChange={(e) => update({ choice: e.target.value })}
        >
          <option value={MANUAL}>Enter date manually</option>
          {WARRANTY_PRESET_MONTHS.map((m) => (
            <option key={m} value={String(m)}>
              {warrantyMonthsLabel(m)}
            </option>
          ))}
          <option value={CUSTOM}>Custom…</option>
        </Select>
        {period.choice === CUSTOM && (
          <div className="flex items-center gap-2">
            <Input
              id={`${periodId}-amount`}
              aria-label="Warranty length"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={period.amount}
              onChange={(e) => update({ amount: e.target.value })}
              className="min-w-0 flex-1"
            />
            <Select
              id={`${periodId}-unit`}
              aria-label="Warranty length unit"
              value={period.unit}
              searchable={false}
              onChange={(e) => update({ unit: e.target.value as Unit })}
              className="w-32"
            >
              <option value="months">Months</option>
              <option value="years">Years</option>
            </Select>
          </div>
        )}
        {hint && (
          <p id={hintId} className="text-muted-foreground text-xs">
            {hint}
          </p>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={expiryId} className="text-sm font-medium">
          Warranty expiry
        </label>
        <DatePicker
          id={expiryId}
          value={calculated ?? value}
          onChange={onChange}
          disabled={calculated != null}
          placeholder="No date"
        />
      </div>
    </>
  );
}

/** The warranty period helper on the asset and accessory forms: a period picked there only
 * calculates the Warranty expiry date and is never stored. Pure, so the forms and any later
 * caller share one rule. */

/** The common warranty terms, in months, offered before "Custom…". */
export const WARRANTY_PRESET_MONTHS = [6, 12, 24, 36] as const;

/** Longest custom period accepted: 10 years. */
export const WARRANTY_MAX_MONTHS = 120;

/** `iso` ("YYYY-MM-DD") plus `months`, on the same day of the month. A day the target month
 * doesn't have falls back to its last day, so 31 Aug + 6 months is 28 (or 29) Feb, not 3 Mar.
 * "" when `iso` isn't a date. */
export function addMonths(iso: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return "";
  const total = Number(match[1]) * 12 + Number(match[2]) - 1 + months;
  const year = Math.floor(total / 12);
  const month = total - year * 12; // 0-based
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(Number(match[3]), lastDay);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

/** The whole number of months from `purchaseDate` to `expiry` when the expiry is exactly that
 * many months on (by addMonths' rule), else null: what an existing record's period was. */
export function inferWarrantyMonths(
  purchaseDate: string,
  expiry: string,
): number | null {
  if (!purchaseDate || !expiry || expiry <= purchaseDate) return null;
  const [py, pm] = purchaseDate.split("-").map(Number);
  const [ey, em] = expiry.split("-").map(Number);
  const months = (ey - py) * 12 + (em - pm);
  if (months < 1 || months > WARRANTY_MAX_MONTHS) return null;
  return addMonths(purchaseDate, months) === expiry ? months : null;
}

/** "6 months", "12 months (1 year)", "36 months (3 years)". */
export function warrantyMonthsLabel(months: number): string {
  const unit = months === 1 ? "month" : "months";
  if (months % 12 !== 0) return `${months} ${unit}`;
  const years = months / 12;
  return `${months} ${unit} (${years} year${years === 1 ? "" : "s"})`;
}

/** Warranty cover on a given day: in warranty (expiry today or later), expired, or no expiry
 * recorded. The asset list's `warranty` filter and the Categories dashboard share these. */
export const WARRANTY_STATES = ["active", "expired", "none"] as const;
export type WarrantyState = (typeof WARRANTY_STATES)[number];

export const WARRANTY_STATE_LABEL: Record<WarrantyState, string> = {
  active: "In warranty",
  expired: "Expired",
  none: "Not recorded",
};

export const WARRANTY_FILTER_PARAM = "warranty";

/** The `warranty` query param's states, as repeated values or a comma list. */
export function parseWarrantyFilter(values: string[]): WarrantyState[] {
  const parts = values.flatMap((v) => v.split(","));
  return WARRANTY_STATES.filter((s) => parts.includes(s));
}

import type { AcquisitionFilter, AcquisitionType } from "@/types/asset";
import { SPEC_NOT_RECORDED } from "@/lib/specifications";

/** assets.acquisition_type values (migration 017), in display order. */
export const ACQUISITION_TYPES = [
  "new",
  "refurbished",
] as const satisfies readonly AcquisitionType[];

export const ACQUISITION_TYPE_LABEL: Record<AcquisitionType, string> = {
  new: "New",
  refurbished: "Refurbished",
};

export function isAcquisitionType(value: unknown): value is AcquisitionType {
  return (ACQUISITION_TYPES as readonly unknown[]).includes(value);
}

/** The asset list's query param: `new`, `refurbished` and/or `none` (not recorded), as repeated
 * values or a comma list. */
export const ACQUISITION_FILTER_PARAM = "acquisition";
export const ACQUISITION_NOT_RECORDED = SPEC_NOT_RECORDED;

export function parseAcquisitionFilter(values: string[]): AcquisitionFilter {
  const parts = values.flatMap((v) => v.split(","));
  return {
    types: ACQUISITION_TYPES.filter((t) => parts.includes(t)),
    notRecorded: parts.includes(ACQUISITION_NOT_RECORDED),
  };
}

/** "New" / "Refurbished" for a stored value (an asset's, or an audit row's old/new value). */
export function acquisitionLabel(value: string | null): string | null {
  return isAcquisitionType(value) ? ACQUISITION_TYPE_LABEL[value] : value;
}

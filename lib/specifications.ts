/** The four kinds of structured specification (migration 016). Shared by the server and the
 * client: Settings → Specifications, the asset form and detail, the filter and the dashboard. */
export const SPEC_KINDS = ["ram", "storage", "processor", "os"] as const;

export type SpecKind = (typeof SPEC_KINDS)[number];

export function isSpecKind(value: unknown): value is SpecKind {
  return (SPEC_KINDS as readonly unknown[]).includes(value);
}

/** What each kind is called in the UI, in the order the UI lists them. */
export const SPEC_KIND_LABEL: Record<SpecKind, string> = {
  ram: "RAM",
  storage: "Storage",
  processor: "Processor",
  os: "Operating system",
};

/** The assets column that holds each kind's option id. */
export const SPEC_KIND_COLUMN = {
  ram: "ram_option_id",
  storage: "storage_option_id",
  processor: "processor_option_id",
  os: "os_option_id",
} as const satisfies Record<SpecKind, string>;

/** Example names shown in Settings, so an admin sees the expected shape of an option. */
export const SPEC_KIND_EXAMPLE: Record<SpecKind, string> = {
  ram: "16GB",
  storage: "512GB SSD",
  processor: "Intel Core i7",
  os: "Windows 11 Pro",
};

export const SPEC_OPTION_NAME_MAX_LENGTH = 100;

/** The assets list / register export query param for each kind. A value is an option id, or
 * SPEC_NOT_RECORDED for assets with nothing chosen for that kind. */
export const SPEC_FILTER_PARAM = {
  ram: "ramId",
  storage: "storageId",
  processor: "processorId",
  os: "osId",
} as const satisfies Record<SpecKind, string>;

export const SPEC_NOT_RECORDED = "none";

/** One kind's filter: assets with any of these options, or (notRecorded) with none chosen. */
export interface SpecFilter {
  optionIds: number[];
  notRecorded: boolean;
}

export type SpecFilters = Record<SpecKind, SpecFilter>;

/** Reads the four specification filters from query params given as repeated values or comma
 * lists (`getAll` is URLSearchParams.getAll, or the page's searchParams equivalent). */
export function parseSpecFilters(
  getAll: (key: string) => string[],
): SpecFilters {
  const filters = {} as SpecFilters;
  for (const kind of SPEC_KINDS) {
    const values = getAll(SPEC_FILTER_PARAM[kind]).flatMap((v) => v.split(","));
    filters[kind] = {
      optionIds: values.map(Number).filter((n) => Number.isInteger(n) && n > 0),
      notRecorded: values.includes(SPEC_NOT_RECORDED),
    };
  }
  return filters;
}

/** One line of text for an asset's specifications, as an issue form's Specifications starts:
 * "Intel Core i5, 16GB RAM, 512GB SSD, Windows 11 Pro, Office 2021". Blank parts are left out;
 * "" when nothing is recorded. A storage option without a drive type (a phone's "64GB") reads as
 * "64GB storage" so it isn't mistaken for RAM. */
export function describeSpecifications(specs: {
  ram: string | null;
  storage: string | null;
  processor: string | null;
  os: string | null;
  otherDetails: string | null;
}): string {
  const storage = specs.storage?.trim();
  return [
    specs.processor?.trim(),
    specs.ram?.trim() && `${specs.ram.trim()} RAM`,
    storage &&
      (/\b(ssd|hdd)\b/i.test(storage) ? storage : `${storage} storage`),
    specs.os?.trim(),
    specs.otherDetails?.trim(),
  ]
    .filter(Boolean)
    .join(", ");
}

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

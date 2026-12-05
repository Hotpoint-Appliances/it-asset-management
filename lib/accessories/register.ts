/** The accessories list (/accessories): its filters, sort and page size, parsed from the URL.
 * Shared by the page and (phase 6) the export, so both read the same query string. Pure: the
 * client list imports it too. The SQL for each filter and sort key lives in lib/db/accessories.ts. */

import { ASSET_PAGE_SIZES, parseAssetPageSize } from "@/lib/assetPageSize";

export const ACCESSORY_SORT_KEYS = [
  "tag",
  "type",
  "status",
  "condition",
  "asset",
  "purchaseDate",
] as const;

export type AccessorySortKey = (typeof ACCESSORY_SORT_KEYS)[number];

export interface AccessorySort {
  key: AccessorySortKey;
  dir: "asc" | "desc";
}

/** In stock = can be attached now; attached = on an asset. Items that are neither (in repair,
 * lost, disposed, or in storage in bad condition) show under All only. */
export type AccessoryAvailability = "in_stock" | "attached";

/** The multi-value id filters and their URL keys. */
export const ACCESSORY_MULTI_FILTERS = [
  "type",
  "status",
  "condition",
  "vendor",
] as const;

export interface AccessoryFilters {
  typeIds: number[];
  statusIds: number[];
  conditionIds: number[];
  vendorIds: number[];
  availability: AccessoryAvailability | null;
  search: string | null;
  sort: AccessorySort | null;
}

export const ACCESSORY_PAGE_SIZES = ASSET_PAGE_SIZES;

type Params = Record<string, string | string[] | undefined>;

/** Id lists may repeat the key or be comma-separated (?type=1,2), like the assets list. */
function all(params: Params, key: string): string[] {
  const value = params[key];
  if (value === undefined) return [];
  return (Array.isArray(value) ? value : [value])
    .flatMap((v) => v.split(","))
    .filter(Boolean);
}

function one(params: Params, key: string): string | null {
  return all(params, key)[0] ?? null;
}

/** A free-text value, taken whole: a comma in a search is part of it. */
function firstRaw(params: Params, key: string): string | null {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

function ids(params: Params, key: string): number[] {
  return all(params, key)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
}

/** Unknown values are dropped rather than rejected, so a stale or hand-edited link still loads. */
export function parseAccessoryFilters(params: Params): AccessoryFilters {
  const sortKey = one(params, "sort");
  const availability = one(params, "availability");
  return {
    typeIds: ids(params, "type"),
    statusIds: ids(params, "status"),
    conditionIds: ids(params, "condition"),
    vendorIds: ids(params, "vendor"),
    availability:
      availability === "in_stock" || availability === "attached"
        ? availability
        : null,
    search: firstRaw(params, "search")?.trim() || null,
    sort:
      sortKey && (ACCESSORY_SORT_KEYS as readonly string[]).includes(sortKey)
        ? {
            key: sortKey as AccessorySortKey,
            dir: one(params, "dir") === "desc" ? "desc" : "asc",
          }
        : null,
  };
}

export const parseAccessoryPageSize = parseAssetPageSize;

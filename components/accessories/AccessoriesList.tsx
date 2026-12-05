"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  MagnifyingGlassIcon,
  PlugIcon,
  PlusIcon,
  UploadSimpleIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/Table";
import { EmptyState } from "@/components/shared/EmptyState";
import { MultiSelectFilter } from "@/components/shared/MultiSelectFilter";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { RefreshButton } from "@/components/shared/RefreshButton";
import { SortableHead } from "@/components/shared/SortableHead";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import {
  conditionBadgeVariant,
  formatLookupName,
  statusBadgeVariant,
} from "@/lib/badgeVariants";
import { formatDate } from "@/lib/format";
import { DEFAULT_ASSET_PAGE_SIZE } from "@/lib/assetPageSize";
import {
  ACCESSORY_MULTI_FILTERS,
  ACCESSORY_PAGE_SIZES,
  type AccessorySort,
  type AccessorySortKey,
} from "@/lib/accessories/register";
import { cn } from "@/lib/utils";
import type {
  AccessoryAvailabilityCounts,
  AccessoryFilterOptions,
  AccessoryItem,
  AccessoryType,
} from "@/types/accessory";

const FILTER_KEYS = [...ACCESSORY_MULTI_FILTERS, "availability"];

export function AccessoriesList({
  items,
  total,
  page,
  pageSize,
  sort,
  counts,
  options,
  receivableTypes,
}: {
  items: AccessoryItem[];
  total: number;
  page: number;
  pageSize: number;
  sort: AccessorySort | null;
  counts: AccessoryAvailabilityCounts;
  options: AccessoryFilterOptions;
  /** Active types, with stock levels, for Receive stock. */
  receivableTypes: AccessoryType[];
}) {
  const router = useRouteLoadingRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get("search") ?? "";
  const [search, setSearch] = React.useState(urlSearch);
  const [prevUrlSearch, setPrevUrlSearch] = React.useState(urlSearch);
  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    setSearch(urlSearch);
  }
  const availability = searchParams.get("availability");
  const selectedTypes = searchParams.getAll("type");

  function pushParams(params: URLSearchParams) {
    params.delete("page");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function update(mutate: (params: URLSearchParams) => void) {
    const params = new URLSearchParams(searchParams.toString());
    mutate(params);
    pushParams(params);
  }

  function setMulti(key: string, values: string[]) {
    update((params) => {
      params.delete(key);
      values.forEach((v) => params.append(key, v));
    });
  }

  function setSingle(key: string, value: string | null) {
    update((params) => {
      if (value) params.set(key, value);
      else params.delete(key);
    });
  }

  function clearFilters() {
    setSearch("");
    const params = new URLSearchParams();
    if (sort) {
      params.set("sort", sort.key);
      params.set("dir", sort.dir);
    }
    const size = searchParams.get("pageSize");
    if (size) params.set("pageSize", size);
    pushParams(params);
  }

  function toggleSort(key: AccessorySortKey) {
    update((params) => {
      if (sort?.key !== key) {
        params.set("sort", key);
        params.set("dir", "asc");
      } else if (sort.dir === "asc") {
        params.set("dir", "desc");
      } else {
        params.delete("sort");
        params.delete("dir");
      }
    });
  }

  function sortableHead(key: AccessorySortKey, label: string) {
    return (
      <SortableHead
        label={label}
        direction={sort?.key === key ? sort.dir : null}
        onSort={() => toggleSort(key)}
      />
    );
  }

  function goToPage(next: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", String(next));
    router.push(`${pathname}?${params.toString()}`);
  }

  function changePageSize(nextSize: number) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextSize === DEFAULT_ASSET_PAGE_SIZE) params.delete("pageSize");
    else params.set("pageSize", String(nextSize));
    const nextPage = Math.floor(((page - 1) * pageSize) / nextSize) + 1;
    if (nextPage > 1) params.set("page", String(nextPage));
    else params.delete("page");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  const hasFilters =
    FILTER_KEYS.some((key) => searchParams.getAll(key).length > 0) ||
    !!searchParams.get("search");
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const lookup = (list: { id: number; name: string }[], lookupName = false) =>
    list.map((o) => ({
      value: String(o.id),
      label: lookupName ? formatLookupName(o.name) : o.name,
    }));
  // Receive stock opens on the filtered type when exactly one is chosen.
  const receiveHref =
    selectedTypes.length === 1
      ? `/accessories/receive?type=${selectedTypes[0]}`
      : "/accessories/receive";

  // The register export takes this page's filters (minus pagination), so what downloads is the
  // filtered set on screen, all pages of it.
  const exportParams = new URLSearchParams(searchParams.toString());
  exportParams.delete("page");
  exportParams.delete("pageSize");
  const exportHref = `/api/reports/accessories${exportParams.size ? `?${exportParams.toString()}` : ""}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Accessories</h1>
          <p className="text-muted-foreground text-sm">
            {total} accessor{total === 1 ? "y" : "ies"}
            {hasFilters ? " match" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RefreshButton />
          <DownloadButton href={exportHref} variant="outline">
            Export
          </DownloadButton>
          <Button variant="outline" asChild>
            <Link href="/accessories/import" aria-label="Import accessories">
              <UploadSimpleIcon weight="bold" className="h-4 w-4" />
              <span className="hidden sm:inline">Import</span>
            </Link>
          </Button>
          <Button asChild>
            <Link href={receiveHref}>
              <PlusIcon weight="bold" className="h-4 w-4" />
              Receive stock
            </Link>
          </Button>
        </div>
      </div>

      <div
        role="group"
        aria-label="Filter by availability"
        className="flex flex-wrap gap-2"
      >
        <Chip
          label="All"
          count={counts.all}
          pressed={!availability}
          onClick={() => setSingle("availability", null)}
        />
        <Chip
          label="In stock"
          count={counts.inStock}
          pressed={availability === "in_stock"}
          dot="bg-success"
          onClick={() =>
            setSingle(
              "availability",
              availability === "in_stock" ? null : "in_stock",
            )
          }
        />
        <Chip
          label="On an asset"
          count={counts.attached}
          pressed={availability === "attached"}
          dot="bg-primary"
          onClick={() =>
            setSingle(
              "availability",
              availability === "attached" ? null : "attached",
            )
          }
        />
      </div>

      <div className="flex flex-col gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSingle("search", search.trim() || null);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <MagnifyingGlassIcon
              weight="bold"
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by tag, serial, invoice, type or asset…"
              aria-label="Search accessories"
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <MultiSelectFilter
            label="Type"
            options={lookup(options.types)}
            selected={selectedTypes}
            onChange={(v) => setMulti("type", v)}
          />
          <MultiSelectFilter
            label="Status"
            options={lookup(options.statuses, true)}
            selected={searchParams.getAll("status")}
            onChange={(v) => setMulti("status", v)}
          />
          <MultiSelectFilter
            label="Condition"
            options={lookup(options.conditions, true)}
            selected={searchParams.getAll("condition")}
            onChange={(v) => setMulti("condition", v)}
          />
          <MultiSelectFilter
            label="Vendor"
            options={lookup(options.vendors)}
            selected={searchParams.getAll("vendor")}
            onChange={(v) => setMulti("vendor", v)}
          />
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="gap-1"
            >
              <XIcon weight="bold" className="h-3.5 w-3.5" />
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={PlugIcon}
          title={hasFilters ? "No accessories found" : "No accessories yet"}
          description={
            hasFilters
              ? "Try adjusting or clearing your filters."
              : receivableTypes.length === 0
                ? "Add an accessory type under Settings → Accessory types, then receive stock of it."
                : "Receive stock to add accessories. Each item gets its own tag."
          }
          action={
            hasFilters || receivableTypes.length === 0 ? undefined : (
              <Button asChild>
                <Link href={receiveHref}>
                  <PlusIcon weight="bold" className="h-4 w-4" />
                  Receive stock
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <Table
            className={cn(
              "transition-opacity",
              router.isPending && "pointer-events-none opacity-60",
            )}
          >
            <TableHeader>
              <TableRow>
                {sortableHead("tag", "Tag")}
                {sortableHead("type", "Type")}
                {sortableHead("status", "Status")}
                {sortableHead("condition", "Condition")}
                {sortableHead("asset", "Asset")}
                <TableHead>Vendor</TableHead>
                {sortableHead("purchaseDate", "Purchased")}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                // The whole row opens the item through a stretched link on its tag.
                <TableRow key={item.id} className="relative">
                  <TableCell className="font-mono text-xs font-medium whitespace-nowrap">
                    <Link
                      href={`/accessories/${item.id}`}
                      className="focus-visible:after:ring-ring after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset"
                    >
                      {item.tag}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <div className="flex max-w-56 flex-col">
                      <span className="font-medium">{item.typeName}</span>
                      {item.serialNumber && (
                        <span className="text-muted-foreground truncate font-mono text-xs">
                          S/N {item.serialNumber}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col items-start gap-1">
                      <Badge variant={statusBadgeVariant(item.statusName)}>
                        {formatLookupName(item.statusName)}
                      </Badge>
                      {item.inStock && (
                        <span className="text-muted-foreground text-xs">
                          In stock
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={conditionBadgeVariant(item.conditionName)}>
                      {formatLookupName(item.conditionName)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {item.assetId ? (
                      <div className="flex max-w-56 flex-col">
                        <span className="font-mono text-xs">
                          {item.assetTag}
                        </span>
                        <span className="text-muted-foreground truncate text-xs">
                          {item.assetName}
                        </span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex max-w-48 flex-col">
                      {item.vendorName ? (
                        <span className="truncate">{item.vendorName}</span>
                      ) : (
                        !item.invoiceNumber && (
                          <span className="text-muted-foreground">–</span>
                        )
                      )}
                      {item.invoiceNumber && (
                        <span className="text-muted-foreground truncate text-xs">
                          Inv. {item.invoiceNumber}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {item.purchaseDate ? (
                      formatDate(item.purchaseDate)
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-4">
              <p className="text-muted-foreground text-sm whitespace-nowrap">
                Showing {(page - 1) * pageSize + 1}–
                {Math.min(page * pageSize, total)} of {total}
              </p>
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="text-muted-foreground text-sm whitespace-nowrap"
                >
                  Rows per page
                </span>
                <Select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(e) => changePageSize(Number(e.target.value))}
                  side="top"
                  disabled={router.isPending}
                  className="h-9 w-20"
                >
                  {ACCESSORY_PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="ml-auto flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Chip({
  label,
  count,
  pressed,
  dot,
  onClick,
}: {
  label: string;
  count: number;
  pressed: boolean;
  dot?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "border-border hover:bg-muted focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none sm:min-h-9",
        pressed && "border-primary bg-primary/10 text-foreground font-medium",
      )}
    >
      {dot && (
        <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", dot)} />
      )}
      {label}
      <span className="text-muted-foreground tabular-nums">{count}</span>
    </button>
  );
}

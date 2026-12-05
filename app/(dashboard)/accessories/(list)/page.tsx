import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import {
  countAccessoryAvailability,
  listAccessoryFilterOptions,
  listAccessoryItems,
} from "@/lib/db/accessories";
import { listAccessoryTypes } from "@/lib/db/accessoryTypes";
import {
  parseAccessoryFilters,
  parseAccessoryPageSize,
} from "@/lib/accessories/register";
import { AccessoriesList } from "@/components/accessories/AccessoriesList";

export const metadata: Metadata = {
  title: "Accessories",
  description:
    "Every accessory item: what's in stock, what's on which asset, and where it was bought.",
};

export default async function AccessoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireRole(["admin", "asset_manager"]);
  const params = await searchParams;
  const filters = parseAccessoryFilters(params);
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = parseAccessoryPageSize(
    typeof params.pageSize === "string" ? params.pageSize : null,
  );

  const [result, counts, options, types] = await Promise.all([
    listAccessoryItems(filters, pageSize, (page - 1) * pageSize),
    countAccessoryAvailability(filters),
    listAccessoryFilterOptions(),
    listAccessoryTypes({ activeOnly: true }),
  ]);

  // A page past the end (a stale link) goes to the last page rather than showing nothing.
  if (result.items.length === 0 && result.total > 0) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "page" || value === undefined) continue;
      (Array.isArray(value) ? value : [value]).forEach((v) =>
        query.append(key, v),
      );
    }
    const lastPage = Math.ceil(result.total / pageSize);
    if (lastPage > 1) query.set("page", String(lastPage));
    const qs = query.toString();
    redirect(qs ? `/accessories?${qs}` : "/accessories");
  }

  return (
    <AccessoriesList
      items={result.items}
      total={result.total}
      page={page}
      pageSize={pageSize}
      sort={filters.sort}
      counts={counts}
      options={options}
      receivableTypes={types}
    />
  );
}

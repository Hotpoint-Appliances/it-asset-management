import type { Metadata } from "next";
import {
  CheckCircleIcon,
  PackageIcon,
  QuestionIcon,
} from "@phosphor-icons/react/ssr";
import { requireSession } from "@/lib/auth/session";
import { getSpecificationBreakdown } from "@/lib/db/dashboard";
import { listAssetStatuses } from "@/lib/db/assetStatuses";
import { listCategories } from "@/lib/db/categories";
import {
  SPEC_FILTER_PARAM,
  SPEC_KINDS,
  SPEC_KIND_LABEL,
  SPEC_NOT_RECORDED,
} from "@/lib/specifications";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { DashboardCategoryFilter } from "@/components/dashboard/DashboardCategoryFilter";
import { StatTile } from "@/components/dashboard/StatTile";
import {
  BarBreakdown,
  type BarItem,
} from "@/components/dashboard/BarBreakdown";
import { RefreshButton } from "@/components/shared/RefreshButton";

export const metadata: Metadata = {
  title: "Specifications dashboard",
  description:
    "RAM, storage, processor and operating system across the fleet, and the assets with none recorded, by category.",
};

function toIds(value: string | string[] | undefined): number[] {
  const values =
    value === undefined ? [] : Array.isArray(value) ? value : [value];
  return values
    .flatMap((v) => v.split(","))
    .map(Number)
    .filter((n) => Number.isInteger(n));
}

/** The Specifications tab of the dashboard, for every role: lib/db/dashboard.ts scopes viewers to
 * their department in SQL. Counts leave disposed assets out, so every link carries the other
 * statuses (and the category filter) and the list shows exactly the counted assets. */
export default async function SpecificationsDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await requireSession();
  const categoryIds = toIds((await searchParams).categoryId);
  const [breakdown, statuses, categories] = await Promise.all([
    getSpecificationBreakdown(session, categoryIds),
    listAssetStatuses(),
    listCategories(),
  ]);

  const base = new URLSearchParams();
  const liveStatusIds = statuses
    .filter((s) => s.name !== "disposed")
    .map((s) => s.id);
  base.set("statusId", liveStatusIds.join(","));
  if (categoryIds.length) base.set("categoryId", categoryIds.join(","));
  const assetsHref = (extra: Record<string, string>) => {
    const params = new URLSearchParams(base);
    for (const [key, value] of Object.entries(extra)) params.set(key, value);
    return `/assets?${params.toString()}`;
  };
  const noneRecorded = breakdown.total - breakdown.anyRecorded;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
            <p className="text-muted-foreground text-sm">
              {session.roleName === "viewer"
                ? "Specifications of your department's assets, disposed assets aside."
                : "Specifications across all departments, disposed assets aside."}
            </p>
          </div>
          <RefreshButton />
        </div>
        <DashboardTabs />
        <div className="flex flex-wrap items-center gap-2">
          <DashboardCategoryFilter
            options={categories.map((c) => ({
              value: String(c.id),
              label: c.name,
            }))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile
          label="Assets"
          value={breakdown.total}
          icon={PackageIcon}
          href={assetsHref({})}
        />
        <StatTile
          label="Specifications recorded"
          value={breakdown.anyRecorded}
          detail="At least one of the four"
          icon={CheckCircleIcon}
        />
        <StatTile
          label="None recorded"
          value={noneRecorded}
          icon={QuestionIcon}
          href={assetsHref(
            Object.fromEntries(
              SPEC_KINDS.map((k) => [SPEC_FILTER_PARAM[k], SPEC_NOT_RECORDED]),
            ),
          )}
          tone={noneRecorded > 0 ? "warning" : "default"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {SPEC_KINDS.map((kind) => {
          const { options, notRecorded } = breakdown.kinds[kind];
          const param = SPEC_FILTER_PARAM[kind];
          const items: BarItem[] = [
            ...options.map((o) => ({
              ...o,
              href: assetsHref({ [param]: String(o.id) }),
            })),
            ...(notRecorded > 0
              ? [
                  {
                    id: -1,
                    name: "Not recorded",
                    count: notRecorded,
                    barClass: "bg-muted-foreground/40",
                    href: assetsHref({ [param]: SPEC_NOT_RECORDED }),
                  },
                ]
              : []),
          ];
          return (
            <BarBreakdown
              key={kind}
              title={SPEC_KIND_LABEL[kind]}
              items={items}
              capitalize={false}
              emptyText="No assets match."
            />
          );
        })}
      </div>
    </div>
  );
}

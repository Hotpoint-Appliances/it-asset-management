import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { getCategoryBreakdown } from "@/lib/db/dashboard";
import { listAssetStatuses } from "@/lib/db/assetStatuses";
import { listAssetConditions } from "@/lib/db/assetConditions";
import { listCategories } from "@/lib/db/categories";
import { formatLookupName } from "@/lib/badgeVariants";
import {
  ACQUISITION_FILTER_PARAM,
  ACQUISITION_NOT_RECORDED,
  ACQUISITION_TYPES,
  ACQUISITION_TYPE_LABEL,
} from "@/lib/acquisition";
import {
  WARRANTY_FILTER_PARAM,
  WARRANTY_STATES,
  WARRANTY_STATE_LABEL,
} from "@/lib/warranty";
import type { CategoryBreakdown, CategoryCount } from "@/types/dashboard";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { DashboardCategoryFilter } from "@/components/dashboard/DashboardCategoryFilter";
import {
  CategoryMatrixCard,
  type MatrixCell,
  type MatrixColumn,
  type MatrixRow,
} from "@/components/dashboard/CategoryMatrixCard";
import { RefreshButton } from "@/components/shared/RefreshButton";

export const metadata: Metadata = {
  title: "Categories dashboard",
  description:
    "Assets per category by status, condition, new or refurbished, and warranty cover.",
};

function toIds(value: string | string[] | undefined): number[] {
  const values =
    value === undefined ? [] : Array.isArray(value) ? value : [value];
  return values
    .flatMap((v) => v.split(","))
    .map(Number)
    .filter((n) => Number.isInteger(n));
}

/** One column of a matrix: its label and the query params that pick out its assets. */
interface ColumnSpec extends MatrixColumn {
  params: Record<string, string>;
}

/** Builds a category × value table from `counts`. `base` holds the params every link shares (the
 * statuses counted and the dashboard's category filter); a row adds its category, a column its
 * value, so each link lists exactly the assets counted in that cell. */
function buildMatrix(
  categories: CategoryBreakdown["categories"],
  counts: CategoryCount[],
  columns: ColumnSpec[],
  base: URLSearchParams,
) {
  const href = (extra: Record<string, string>) => {
    const params = new URLSearchParams(base);
    for (const [key, value] of Object.entries(extra)) params.set(key, value);
    return `/assets?${params.toString()}`;
  };
  const countOf = (categoryId: number | null, key: string | null) =>
    counts
      .filter(
        (c) =>
          (categoryId == null || c.categoryId === categoryId) &&
          (key == null || c.key === key),
      )
      .reduce((sum, c) => sum + c.count, 0);

  const rows: MatrixRow[] = categories
    .map((cat) => {
      const categoryParam = { categoryId: String(cat.id) };
      return {
        id: cat.id,
        name: cat.name,
        cells: columns.map((col) => ({
          count: countOf(cat.id, col.key),
          href: href({ ...categoryParam, ...col.params }),
        })),
        total: { count: countOf(cat.id, null), href: href(categoryParam) },
      };
    })
    // A category whose only assets are disposed has nothing to show outside the status table.
    .filter((row) => row.total.count > 0);
  const totals: MatrixCell[] = columns.map((col) => ({
    count: countOf(null, col.key),
    href: href(col.params),
  }));
  const grandTotal: MatrixCell = { count: countOf(null, null), href: href({}) };
  return { columns, rows, totals, grandTotal };
}

/** The Categories tab of the dashboard, for every role: lib/db/dashboard.ts scopes viewers to
 * their department in SQL. The status table counts every status, disposed included; the other
 * three leave disposed assets out, so their links carry the other statuses. */
export default async function CategoriesDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await requireSession();
  const categoryIds = toIds((await searchParams).categoryId);
  const [breakdown, statuses, conditions, categories] = await Promise.all([
    getCategoryBreakdown(session, categoryIds),
    listAssetStatuses(),
    listAssetConditions(),
    listCategories(),
  ]);

  const allBase = new URLSearchParams();
  if (categoryIds.length) allBase.set("categoryId", categoryIds.join(","));
  const liveBase = new URLSearchParams(allBase);
  liveBase.set(
    "statusId",
    statuses
      .filter((s) => s.name !== "disposed")
      .map((s) => s.id)
      .join(","),
  );

  const status = buildMatrix(
    breakdown.categories,
    breakdown.counts.status,
    statuses.map((s) => ({
      key: String(s.id),
      label: formatLookupName(s.name),
      params: { statusId: String(s.id) },
    })),
    allBase,
  );
  const condition = buildMatrix(
    breakdown.categories,
    breakdown.counts.condition,
    conditions.map((c) => ({
      key: String(c.id),
      label: formatLookupName(c.name),
      params: { conditionId: String(c.id) },
    })),
    liveBase,
  );
  const acquisition = buildMatrix(
    breakdown.categories,
    breakdown.counts.acquisition,
    [
      ...ACQUISITION_TYPES.map((t) => ({
        key: t,
        label: ACQUISITION_TYPE_LABEL[t],
        params: { [ACQUISITION_FILTER_PARAM]: t },
      })),
      {
        key: ACQUISITION_NOT_RECORDED,
        label: "Not recorded",
        params: { [ACQUISITION_FILTER_PARAM]: ACQUISITION_NOT_RECORDED },
      },
    ],
    liveBase,
  );
  const warranty = buildMatrix(
    breakdown.categories,
    breakdown.counts.warranty,
    WARRANTY_STATES.map((w) => ({
      key: w,
      label: WARRANTY_STATE_LABEL[w],
      params: { [WARRANTY_FILTER_PARAM]: w },
    })),
    liveBase,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
            <p className="text-muted-foreground text-sm">
              {session.roleName === "viewer"
                ? "Your department's assets, category by category."
                : "Assets across all departments, category by category."}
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

      <CategoryMatrixCard
        title="Status by category"
        caption="Every status, disposed included."
        {...status}
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <CategoryMatrixCard
          title="Condition by category"
          caption="Disposed assets aside."
          {...condition}
        />
        <CategoryMatrixCard
          title="New or refurbished by category"
          caption="Disposed assets aside. Set under Acquired as on the asset."
          {...acquisition}
        />
        <CategoryMatrixCard
          title="Warranty by category"
          caption="Disposed assets aside. In warranty means the expiry is today or later."
          {...warranty}
          className="xl:col-span-2"
        />
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import {
  CoinsIcon,
  PackageIcon,
  PlugIcon,
  WarningIcon,
} from "@phosphor-icons/react/ssr";
import { requireRole } from "@/lib/auth/session";
import { listAccessoryTypes } from "@/lib/db/accessoryTypes";
import {
  countAccessoriesBy,
  getAccessoryStockSummary,
  listMonthlyAccessoryMovement,
} from "@/lib/db/accessoryAnalytics";
import { isLowStock } from "@/lib/accessories/stock";
import { formatCurrency } from "@/lib/format";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { StatTile } from "@/components/dashboard/StatTile";
import {
  StatusDonut,
  type DonutItem,
} from "@/components/dashboard/StatusDonut";
import { TrendCard, type TrendSeries } from "@/components/dashboard/TrendCard";
import {
  BarBreakdown,
  type BarItem,
} from "@/components/dashboard/BarBreakdown";
import { StockLevelsCard } from "@/components/dashboard/StockLevelsCard";
import { RefreshButton } from "@/components/shared/RefreshButton";

export const metadata: Metadata = {
  title: "Accessories dashboard",
  description:
    "Accessory stock at a glance: items in stock and on assets, low-stock types, stock value, stock against reorder levels, items received and added to assets per month, and items by status and condition.",
};

/** Slice color per item status, as theme variables so the donut follows dark mode. Any other
 * status takes the next shade of the accent. */
const STATUS_COLOR: Record<string, string> = {
  active: "var(--success)",
  in_storage: "var(--primary)",
  lost: "var(--destructive)",
  stolen: "var(--destructive)",
  disposed: "color-mix(in oklab, var(--muted-foreground) 40%, transparent)",
};
const ACCENT_SHADES = [60, 35].map(
  (pct) => `color-mix(in oklab, var(--primary) ${pct}%, transparent)`,
);
/** Conditions whose items don't count as stock (IN_STOCK_SQL). */
const UNUSABLE_CONDITIONS = new Set(["bad", "worse"]);

const TREND_SERIES: TrendSeries<"received" | "issued">[] = [
  { key: "received", label: "Received", color: "var(--primary)" },
  {
    key: "issued",
    label: "Added to assets",
    color: "var(--success)",
    dash: "5 4",
  },
];

/** The Accessories tab of the dashboard. Admin and asset manager, like the Accessories pages. */
export default async function AccessoriesDashboardPage() {
  await requireRole(["admin", "asset_manager"]);
  const [summary, types, byStatus, byCondition, monthly] = await Promise.all([
    getAccessoryStockSummary(),
    listAccessoryTypes({ activeOnly: true }),
    countAccessoriesBy("status"),
    countAccessoriesBy("condition"),
    listMonthlyAccessoryMovement(),
  ]);

  const low = types.filter(isLowStock);
  const total = byStatus.reduce((n, s) => n + s.count, 0);
  let otherStatuses = 0;
  const statusSlices: DonutItem[] = byStatus.map((s) => ({
    ...s,
    color:
      STATUS_COLOR[s.name] ??
      ACCENT_SHADES[otherStatuses++ % ACCENT_SHADES.length],
    href: `/accessories?status=${s.id}`,
  }));
  const conditionBars: BarItem[] = byCondition.map((c) => ({
    ...c,
    barClass: UNUSABLE_CONDITIONS.has(c.name) ? "bg-destructive" : undefined,
    href: `/accessories?condition=${c.id}`,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
            <p className="text-muted-foreground text-sm">
              Accessory stock across all types.
            </p>
          </div>
          <RefreshButton />
        </div>
        <DashboardTabs />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="In stock"
          value={summary.inStock}
          icon={PackageIcon}
          href="/accessories?availability=in_stock"
        />
        <StatTile
          label="On an asset"
          value={summary.attached}
          icon={PlugIcon}
          href="/accessories?availability=attached"
        />
        <StatTile
          label="Low-stock types"
          value={low.length}
          detail={
            low.length > 0
              ? low
                  .slice(0, 2)
                  .map((t) => t.name)
                  .join(", ") + (low.length > 2 ? ` +${low.length - 2}` : "")
              : undefined
          }
          icon={WarningIcon}
          href="#stock-levels"
          tone={low.length > 0 ? "warning" : "default"}
        />
        <StatTile
          label="Stock value"
          value={formatCurrency(summary.stockValue)}
          detail={
            summary.stockWithoutCost > 0
              ? `${summary.stockWithoutCost} without a cost`
              : undefined
          }
          icon={CoinsIcon}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <StockLevelsCard types={types} className="lg:col-span-2" />
        <StatusDonut
          title="Items by status"
          items={statusSlices}
          total={total}
          unit="items"
          emptyText="No accessories yet."
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TrendCard
          title="Received vs added to assets"
          caption="Accessory items received into stock and added to assets per month"
          series={TREND_SERIES}
          data={monthly}
          className="lg:col-span-2"
        />
        <BarBreakdown
          title="Items by condition"
          items={conditionBars}
          emptyText="No accessories yet."
        />
      </div>
    </div>
  );
}

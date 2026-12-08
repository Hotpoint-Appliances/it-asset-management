import type { Metadata } from "next";
import {
  ArchiveIcon,
  PackageIcon,
  ShieldWarningIcon,
  WarningIcon,
  WrenchIcon,
} from "@phosphor-icons/react/ssr";
import { statusKey } from "@/lib/badgeVariants";
import { requireSession } from "@/lib/auth/session";
import {
  getFleetOverview,
  listWarrantyExpiring,
  countWarrantyExpiring,
  listRecentActivity,
  listAssetsInRepair,
  getLifecycleOverview,
  listMonthlyMovement,
} from "@/lib/db/dashboard";
import { getWarrantyWindows } from "@/lib/db/systemSettings";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { StatTile } from "@/components/dashboard/StatTile";
import {
  BarBreakdown,
  type BarItem,
} from "@/components/dashboard/BarBreakdown";
import {
  StatusDonut,
  type DonutItem,
} from "@/components/dashboard/StatusDonut";
import { WarrantyExpiringCard } from "@/components/dashboard/WarrantyExpiringCard";
import { RecentActivityCard } from "@/components/dashboard/RecentActivityCard";
import { InRepairCard } from "@/components/dashboard/InRepairCard";
import { LifecycleCard } from "@/components/dashboard/LifecycleCard";
import { MovementTrendCard } from "@/components/dashboard/MovementTrendCard";
import { RefreshButton } from "@/components/shared/RefreshButton";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Asset totals (disposed shown apart), assets in storage, totals by status, category, department and location, assets added vs disposed per month, asset age and refresh due, assets in repair, warranties expiring soon and recent activity.",
};

/** Donut color per status, defined once here (like lib/badgeVariants.ts for badges) as theme
 * variables so slices follow dark mode. Any other status (one an admin added) takes the next
 * shade of the accent, so two of them never share a slice color. */
const STATUS_COLOR: Record<string, string> = {
  active: "var(--success)",
  in_repair: "var(--warning)",
  lost: "var(--destructive)",
  stolen: "var(--destructive)",
  disposed: "color-mix(in oklab, var(--muted-foreground) 40%, transparent)",
};
/** Broken assets nobody is repairing yet, kept apart from the in-repair count. */
const NEEDS_ATTENTION_STATUSES = new Set(["faulty", "beyond_repair"]);
const ACCENT_SHADES = [100, 60, 35].map(
  (pct) => `color-mix(in oklab, var(--primary) ${pct}%, transparent)`,
);

/** Fleet dashboard (phase-6). Every widget's data comes from lib/db/dashboard.ts, which scopes
 * to the session user's department for viewers in SQL, so nothing here filters by role. */
export default async function DashboardPage() {
  const session = await requireSession();
  const windows = await getWarrantyWindows();
  const [
    overview,
    warranty,
    warrantyCounts,
    activity,
    repairs,
    lifecycle,
    movement,
  ] = await Promise.all([
    getFleetOverview(session),
    listWarrantyExpiring(windows[windows.length - 1], session),
    countWarrantyExpiring(windows, session),
    listRecentActivity(session, 8),
    listAssetsInRepair(session),
    getLifecycleOverview(session),
    listMonthlyMovement(session),
  ]);

  // The tile and the "Assets in repair" card both mean assets whose status is in_repair.
  const inRepairStatus = overview.byStatus.find((s) => s.name === "in_repair");
  const inRepair = inRepairStatus?.count ?? 0;
  // The headline total leaves disposed assets out, like the category, department and location
  // breakdowns, so it links to the same set: every status but disposed.
  const fleetStatusIds = overview.byStatus
    .filter((s) => s.name !== "disposed")
    .map((s) => s.id);
  const inStorage = overview.byStatus.find((s) => s.name === "in_storage");
  const needsAttentionStatuses = overview.byStatus.filter((s) =>
    NEEDS_ATTENTION_STATUSES.has(statusKey(s.name)),
  );
  const needsAttention = needsAttentionStatuses.reduce(
    (sum, s) => sum + s.count,
    0,
  );
  let otherStatuses = 0;
  const statusSlices: DonutItem[] = overview.byStatus.map((s) => ({
    ...s,
    color:
      STATUS_COLOR[s.name] ??
      ACCENT_SHADES[otherStatuses++ % ACCENT_SHADES.length],
    href: `/assets?statusId=${s.id}`,
  }));
  // These breakdowns count only assets still in the fleet, so their links carry the same
  // statuses; otherwise the list would include the disposed ones the bar left out.
  const fleetStatusParam = `statusId=${fleetStatusIds.join(",")}`;
  const categoryBars: BarItem[] = overview.byCategory.map((c) => ({
    ...c,
    href: `/assets?categoryId=${c.id}&${fleetStatusParam}`,
  }));
  const departmentBars: BarItem[] = overview.byDepartment.map((d) => ({
    ...d,
    href: `/assets?departmentId=${d.id}&${fleetStatusParam}`,
  }));
  const locationBars: BarItem[] = overview.byLocation.map((l) => ({
    ...l,
    href: `/assets?locationId=${l.id}&${fleetStatusParam}`,
  }));
  // From its own count: the warranty list is capped, so counting its rows could fall short.
  const expiringSoon = warrantyCounts[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
            <p className="text-muted-foreground text-sm">
              {session.roleName === "viewer"
                ? "Fleet overview for your department."
                : "Fleet overview across all departments."}
            </p>
          </div>
          <RefreshButton />
        </div>
        <DashboardTabs />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatTile
          label="Total assets"
          value={overview.total - overview.disposed}
          detail={
            overview.disposed > 0
              ? `+ ${overview.disposed.toLocaleString("en-KE")} disposed`
              : undefined
          }
          icon={PackageIcon}
          href={`/assets?statusId=${fleetStatusIds.join(",")}`}
        />
        <StatTile
          label="In storage"
          value={inStorage?.count ?? 0}
          icon={ArchiveIcon}
          href={inStorage ? `/assets?statusId=${inStorage.id}` : undefined}
        />
        <StatTile
          label="In repair"
          value={inRepair}
          icon={WrenchIcon}
          href={
            inRepairStatus ? `/assets?statusId=${inRepairStatus.id}` : undefined
          }
          tone={inRepair > 0 ? "warning" : "default"}
        />
        <StatTile
          label="Needs attention"
          value={needsAttention}
          icon={WarningIcon}
          href={
            needsAttentionStatuses.length
              ? `/assets?statusId=${needsAttentionStatuses.map((s) => s.id).join(",")}`
              : undefined
          }
          tone={needsAttention > 0 ? "warning" : "default"}
        />
        <StatTile
          label={`Warranty ≤ ${windows[0]}d`}
          value={expiringSoon}
          icon={ShieldWarningIcon}
          tone={expiringSoon > 0 ? "warning" : "default"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <StatusDonut
          title="Assets by status"
          items={statusSlices}
          total={overview.total}
        />
        <BarBreakdown title="Assets by category" items={categoryBars} />
        <BarBreakdown title="Assets by department" items={departmentBars} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <BarBreakdown title="Assets by location" items={locationBars} />
        <MovementTrendCard data={movement} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <LifecycleCard data={lifecycle} />
        <WarrantyExpiringCard
          items={warranty}
          windows={windows}
          counts={warrantyCounts}
        />
        <InRepairCard
          items={repairs}
          total={inRepair}
          href={
            inRepairStatus ? `/assets?statusId=${inRepairStatus.id}` : undefined
          }
        />
      </div>

      <RecentActivityCard items={activity} />
    </div>
  );
}

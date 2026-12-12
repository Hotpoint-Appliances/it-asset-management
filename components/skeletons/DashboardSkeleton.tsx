import {
  ArchiveIcon,
  CheckCircleIcon,
  ClockIcon,
  CoinsIcon,
  HourglassIcon,
  PackageIcon,
  PlugIcon,
  QuestionIcon,
  ShieldWarningIcon,
  TimerIcon,
  WarningCircleIcon,
  WarningIcon,
  WrenchIcon,
} from "@phosphor-icons/react/ssr";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { cn } from "@/lib/utils";
import {
  PageHeaderSkeleton,
  RefreshButtonSkeleton,
} from "./PageHeaderSkeleton";

/** Mirrors app/(dashboard)/(overview)/page.tsx widget for widget: stat tiles, the status donut and bar
 * breakdowns, the trend chart, lifecycle and the two list cards, and recent activity. */
export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <DashboardHeaderSkeleton />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatTileSkeleton label="Total assets" icon={PackageIcon} />
        <StatTileSkeleton label="In storage" icon={ArchiveIcon} />
        <StatTileSkeleton label="In repair" icon={WrenchIcon} />
        <StatTileSkeleton label="Needs attention" icon={WarningIcon} />
        {/* The warranty label carries the configured window, so it's data. */}
        <StatTileSkeleton icon={ShieldWarningIcon} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <DonutSkeleton title="Assets by status" />
        <BarBreakdownSkeleton title="Assets by category" />
        <BarBreakdownSkeleton title="Assets by department" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <BarBreakdownSkeleton title="Assets by location" />
        <TrendSkeleton title="Added vs disposed" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <LifecycleSkeleton />
        <ListCardSkeleton title="Warranty expiring soon" rows={4} withFilter />
        <ListCardSkeleton title="Assets in repair" rows={4} />
      </div>

      <ListCardSkeleton title="Recent activity" rows={8} activity />
    </div>
  );
}

function StatTileSkeleton({
  label,
  icon: Icon,
}: {
  label?: string;
  icon: PhosphorIcon;
}) {
  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          {label ? (
            <p className="text-muted-foreground min-w-0 text-xs font-medium tracking-wide break-words uppercase">
              {label}
            </p>
          ) : (
            <Skeleton className="my-0.5 h-3 w-24" />
          )}
          <div className="bg-muted text-muted-foreground flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
            <Icon weight="bold" className="h-5 w-5" />
          </div>
        </div>
        <Skeleton className="mt-auto h-9 w-16" />
      </CardContent>
    </Card>
  );
}

/** Ring outline + legend rows, the same footprint as StatusDonut. */
function DonutSkeleton({ title }: { title: string }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-4 pt-0">
        <div className="border-muted h-36 w-36 shrink-0 animate-pulse rounded-full border-[24px]" />
        <ul className="grid w-full gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-1">
          {NAME_WIDTHS.map((width, i) => (
            <li key={i} className="flex items-center gap-2 py-1">
              <Skeleton className="h-2.5 w-2.5 rounded-full" />
              <Skeleton className={cn("h-4 flex-none", width)} />
              <Skeleton className="ml-auto h-4 w-6" />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** The page header plus the real tab bar (it renders from the session, no data needed). */
function DashboardHeaderSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeaderSkeleton
        title="Dashboard"
        align="start"
        actions={<RefreshButtonSkeleton />}
      />
      <DashboardTabs />
    </div>
  );
}

/** Mirrors app/(dashboard)/dashboard/issue-forms/page.tsx: five tiles, the status donut and
 * trend, then the pending, disputes and department cards. */
export function IssueFormsDashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <DashboardHeaderSkeleton />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatTileSkeleton label="Awaiting signature" icon={HourglassIcon} />
        <StatTileSkeleton label="Signed this month" icon={CheckCircleIcon} />
        <StatTileSkeleton label="Disputed" icon={WarningCircleIcon} />
        <StatTileSkeleton label="Expired links" icon={ClockIcon} />
        <StatTileSkeleton label="Median time to sign" icon={TimerIcon} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <DonutSkeleton title="Forms by status" />
        <TrendSkeleton title="Issued vs signed" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ListCardSkeleton title="Waiting longest to sign" rows={4} />
        <ListCardSkeleton title="Open disputes" rows={3} />
        <BarBreakdownSkeleton title="Forms by department" />
      </div>
    </div>
  );
}

/** Mirrors app/(dashboard)/dashboard/accessories/page.tsx: four tiles, stock levels and the
 * status donut, then the trend and the condition bars. */
export function AccessoriesDashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <DashboardHeaderSkeleton />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTileSkeleton label="In stock" icon={PackageIcon} />
        <StatTileSkeleton label="On an asset" icon={PlugIcon} />
        <StatTileSkeleton label="Low-stock types" icon={WarningIcon} />
        <StatTileSkeleton label="Stock value" icon={CoinsIcon} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Stock vs reorder level</CardTitle>
            <p className="text-muted-foreground text-xs">
              In stock: in storage, not on an asset, and not in bad or worse
              condition. The tick marks the reorder level.
            </p>
          </CardHeader>
          <CardContent className="pt-0">
            <ul className="flex flex-col gap-1">
              {BAR_WIDTHS.map((barWidth, i) => (
                <li
                  key={i}
                  className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 py-1.5 sm:grid-cols-[minmax(0,10rem)_1fr_auto]"
                >
                  <Skeleton className={cn("h-4", NAME_WIDTHS[i])} />
                  <div className="bg-muted h-2.5 overflow-clip rounded-full">
                    <div
                      className={cn(
                        "bg-muted-foreground/20 h-full animate-pulse rounded-full",
                        barWidth,
                      )}
                    />
                  </div>
                  <Skeleton className="h-4 w-20" />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <DonutSkeleton title="Items by status" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TrendSkeleton title="Received vs added to assets" />
        <BarBreakdownSkeleton title="Items by condition" />
      </div>
    </div>
  );
}

/** Mirrors app/(dashboard)/dashboard/specifications/page.tsx: the Category filter, three tiles,
 * then one bar card per specification list. */
export function SpecificationsDashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <DashboardHeaderSkeleton />
        <Skeleton className="h-8 w-[6.75rem] rounded-md" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTileSkeleton label="Assets" icon={PackageIcon} />
        <StatTileSkeleton
          label="Specifications recorded"
          icon={CheckCircleIcon}
        />
        <StatTileSkeleton label="None recorded" icon={QuestionIcon} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarBreakdownSkeleton title="RAM" />
        <BarBreakdownSkeleton title="Storage" />
        <BarBreakdownSkeleton title="Processor" />
        <BarBreakdownSkeleton title="Operating system" />
      </div>
    </div>
  );
}

/** Mirrors app/(dashboard)/dashboard/categories/page.tsx: the Category filter, the status table,
 * then the condition, new-or-refurbished and warranty tables. */
export function CategoriesDashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <DashboardHeaderSkeleton />
        <Skeleton className="h-8 w-[6.75rem] rounded-md" />
      </div>
      <MatrixSkeleton title="Status by category" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <MatrixSkeleton title="Condition by category" />
        <MatrixSkeleton title="New or refurbished by category" />
        <MatrixSkeleton
          title="Warranty by category"
          className="xl:col-span-2"
        />
      </div>
    </div>
  );
}

function MatrixSkeleton({
  title,
  className,
}: {
  title: string;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <Skeleton className="h-3 w-40" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pt-0">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

function TrendSkeleton({ title }: { title: string }) {
  return (
    <Card className="lg:col-span-2">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-x-4 gap-y-2 pb-3">
        <div className="flex flex-col gap-1.5">
          <CardTitle className="text-base">{title}</CardTitle>
          <p className="text-muted-foreground text-xs">Last 12 months</p>
        </div>
        <Skeleton className="h-5 w-48" />
      </CardHeader>
      <CardContent className="pt-0">
        <Skeleton className="h-56 w-full" />
      </CardContent>
    </Card>
  );
}

function LifecycleSkeleton() {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Lifecycle</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5 pt-0">
        <div className="grid grid-cols-2 gap-3">
          <FigureSkeleton label="Past useful life" />
          {/* The real label carries the window from getLifecycleOverview's default. Spelling it out
              lets it wrap exactly as the loaded one does, so the card does not jump. */}
          <FigureSkeleton label="Due within 6 months" />
        </div>
        <ul className="flex flex-col gap-2.5">
          {BAR_WIDTHS.slice(0, 4).map((barWidth, i) => (
            <li
              key={i}
              className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3 py-0.5"
            >
              <Skeleton className={cn("h-4", NAME_WIDTHS[i])} />
              <div className="bg-muted h-2.5 overflow-clip rounded-full">
                <div
                  className={cn(
                    "bg-muted-foreground/20 h-full animate-pulse rounded-full",
                    barWidth,
                  )}
                />
              </div>
              <Skeleton className="ml-auto h-4 w-6" />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function FigureSkeleton({ label }: { label: string }) {
  return (
    <div className="bg-muted/50 flex flex-col rounded-lg px-3 py-2.5">
      <p className="text-muted-foreground text-xs">{label}</p>
      <div className="mt-auto pt-0.5">
        <Skeleton className="h-8 w-8" />
      </div>
    </div>
  );
}

const BAR_WIDTHS = ["w-[85%]", "w-[60%]", "w-[40%]", "w-[25%]", "w-[10%]"];
const NAME_WIDTHS = ["w-20", "w-24", "w-16", "w-28", "w-20"];

function BarBreakdownSkeleton({ title }: { title: string }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <ul className="flex flex-col gap-2.5">
          {BAR_WIDTHS.map((barWidth, i) => (
            <li
              key={i}
              className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3 py-0.5"
            >
              <Skeleton className={cn("h-4", NAME_WIDTHS[i])} />
              {/* The track is the real (static) bar track; only the fill is a placeholder. */}
              <div className="bg-muted h-2.5 overflow-clip rounded-full">
                <div
                  className={cn(
                    "bg-muted-foreground/20 h-full animate-pulse rounded-full",
                    barWidth,
                  )}
                />
              </div>
              <Skeleton className="ml-auto h-4 w-6" />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

const PRIMARY_WIDTHS = ["w-40", "w-32", "w-48", "w-36"];
const SECONDARY_WIDTHS = ["w-56", "w-48", "w-60", "w-44"];

/** Shared shape of the warranty, in-repair and recent-activity cards: a divided list of
 * two-line rows, with a trailing badge (or a timestamp, for activity). */
function ListCardSkeleton({
  title,
  rows,
  withFilter = false,
  activity = false,
}: {
  title: string;
  rows: number;
  withFilter?: boolean;
  activity?: boolean;
}) {
  return (
    <Card>
      <CardHeader
        className={cn(
          "pb-3",
          withFilter &&
            "flex flex-row flex-wrap items-center justify-between gap-2",
        )}
      >
        <CardTitle className="text-base">{title}</CardTitle>
        {withFilter && <Skeleton className="h-7 w-28" />}
      </CardHeader>
      <CardContent className="pt-0">
        <ul className="divide-border flex flex-col divide-y">
          {Array.from({ length: rows }).map((_, i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Skeleton className={cn("h-4", PRIMARY_WIDTHS[i % 4])} />
                <Skeleton className={cn("h-3", SECONDARY_WIDTHS[i % 4])} />
              </div>
              {activity ? (
                <Skeleton className="h-3 w-14 self-start" />
              ) : (
                <Skeleton className="h-5.5 w-14 rounded-full" />
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

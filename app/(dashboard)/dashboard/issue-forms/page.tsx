import type { Metadata } from "next";
import {
  CheckCircleIcon,
  ClockIcon,
  HourglassIcon,
  TimerIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react/ssr";
import { requireRole } from "@/lib/auth/session";
import { countIssueFormsByStatus } from "@/lib/db/issueForms";
import {
  countIssueFormsByDepartment,
  getTimeToSign,
  listDisputedIssueForms,
  listMonthlyIssueForms,
  listPendingIssueForms,
} from "@/lib/db/issueFormAnalytics";
import {
  ISSUE_FORM_STATUSES,
  parseIssueFormFilters,
} from "@/lib/issueForms/register";
import { ISSUE_FORM_STATUS_LABELS } from "@/lib/issueForms/rules";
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
import {
  DisputedFormsCard,
  PendingFormsCard,
} from "@/components/dashboard/IssueFormCards";
import { RefreshButton } from "@/components/shared/RefreshButton";
import type { IssueFormStatus } from "@/types/issueForm";

export const metadata: Metadata = {
  title: "Issue forms dashboard",
  description:
    "Equipment issue forms at a glance: awaiting signature, signed this month, disputes, expired links, time to sign, forms issued vs signed per month and by department.",
};

/** Slice color per form status, as theme variables so the donut follows dark mode. Matches the
 * badge tones in ISSUE_FORM_STATUS_VARIANTS; the three neutral statuses take muted shades. */
const STATUS_COLOR: Record<IssueFormStatus, string> = {
  pending: "var(--warning)",
  acknowledged: "var(--success)",
  disputed: "var(--destructive)",
  expired: "color-mix(in oklab, var(--warning) 45%, var(--muted-foreground))",
  voided: "color-mix(in oklab, var(--muted-foreground) 40%, transparent)",
  superseded: "color-mix(in oklab, var(--primary) 35%, transparent)",
};

const TREND_SERIES: TrendSeries<"issued" | "signed">[] = [
  { key: "issued", label: "Issued", color: "var(--primary)" },
  {
    key: "signed",
    label: "Signed",
    color: "var(--success)",
    dash: "5 4",
  },
];

/** Statuses counted per department: the forms that stood (see countIssueFormsByDepartment). */
const STANDING_STATUSES: IssueFormStatus[] = [
  "pending",
  "disputed",
  "acknowledged",
  "expired",
];

function days(value: number | null): string {
  if (value === null) return "–";
  if (value < 1) return "< 1 day";
  return `${value.toLocaleString("en-KE")} ${value === 1 ? "day" : "days"}`;
}

/** The Issue forms tab of the dashboard. Staff-only, like the issue forms register: forms carry
 * payroll numbers and personal emails. Counts reuse the register's own query, so a tile and the
 * register list it links to always agree. */
export default async function IssueFormsDashboardPage() {
  await requireRole(["admin", "asset_manager"]);
  const [counts, monthly, timeToSign, pending, disputes, byDepartment] =
    await Promise.all([
      countIssueFormsByStatus(parseIssueFormFilters({})),
      listMonthlyIssueForms(),
      getTimeToSign(),
      listPendingIssueForms(),
      listDisputedIssueForms(),
      countIssueFormsByDepartment(),
    ]);

  const total = ISSUE_FORM_STATUSES.reduce((n, s) => n + counts[s], 0);
  const thisMonth = monthly[monthly.length - 1];
  const lastMonth = monthly[monthly.length - 2];
  const statusSlices: DonutItem[] = ISSUE_FORM_STATUSES.map((status, i) => ({
    id: i,
    name: ISSUE_FORM_STATUS_LABELS[status],
    count: counts[status],
    color: STATUS_COLOR[status],
    href: `/issue-forms?status=${status}`,
  }));
  const standing = STANDING_STATUSES.map((s) => `status=${s}`).join("&");
  const departmentBars: BarItem[] = byDepartment.map((d) => ({
    ...d,
    href: `/issue-forms?department=${encodeURIComponent(d.name)}&${standing}`,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
            <p className="text-muted-foreground text-sm">
              Equipment issue forms across all departments.
            </p>
          </div>
          <RefreshButton />
        </div>
        <DashboardTabs />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatTile
          label="Awaiting signature"
          value={counts.pending}
          detail={
            counts.emailFailed > 0
              ? `${counts.emailFailed} email failed`
              : undefined
          }
          icon={HourglassIcon}
          href="/issue-forms?status=pending"
          tone={counts.emailFailed > 0 ? "warning" : "default"}
        />
        <StatTile
          label="Signed this month"
          value={thisMonth?.signed ?? 0}
          detail={lastMonth ? `${lastMonth.signed} last month` : undefined}
          icon={CheckCircleIcon}
        />
        <StatTile
          label="Disputed"
          value={counts.disputed}
          icon={WarningCircleIcon}
          href="/issue-forms?status=disputed"
          tone={counts.disputed > 0 ? "danger" : "default"}
        />
        <StatTile
          label="Expired links"
          value={counts.expired}
          icon={ClockIcon}
          href="/issue-forms?status=expired"
          tone={counts.expired > 0 ? "warning" : "default"}
        />
        <StatTile
          label="Median time to sign"
          value={days(timeToSign.medianDays)}
          detail={
            timeToSign.signedCount > 0
              ? `${Math.round((timeToSign.beforeReminderCount / timeToSign.signedCount) * 100)}% within ${timeToSign.firstReminderDays} days`
              : undefined
          }
          icon={TimerIcon}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <StatusDonut
          title="Forms by status"
          items={statusSlices}
          total={total}
          unit="forms"
          emptyText="No issue forms yet."
        />
        <TrendCard
          title="Issued vs signed"
          caption="Issue forms issued and signed per month"
          series={TREND_SERIES}
          data={monthly}
          className="lg:col-span-2"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <PendingFormsCard items={pending.items} total={pending.total} />
        <DisputedFormsCard items={disputes} total={counts.disputed} />
        <BarBreakdown
          title="Forms by department"
          items={departmentBars}
          emptyText="No issue forms yet."
        />
      </div>
    </div>
  );
}

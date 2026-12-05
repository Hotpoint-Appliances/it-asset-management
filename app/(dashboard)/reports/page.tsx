import type { Metadata } from "next";
import {
  ClipboardTextIcon,
  PlugIcon,
  SignatureIcon,
  TrashIcon,
  TrendDownIcon,
} from "@phosphor-icons/react/ssr";
import { requireSession } from "@/lib/auth/session";
import { ReportCard } from "@/components/reports/ReportCard";
import { AuditTrailReportCard } from "@/components/reports/AuditTrailReportCard";

export const metadata: Metadata = {
  title: "Reports",
  description:
    "Excel exports of the asset register, audit trail, disposal register, depreciation summary, issue form register and accessories register.",
};

/** Reports hub (phase-6). Who sees what mirrors the export routes' own role checks: everyone
 * gets the register and audit trail (viewers scoped to their department by the query), while the
 * finance-flavoured disposal register and depreciation summary, the issue form register (forms
 * carry payroll numbers) and the accessories register are admin / asset_manager only.
 * The routes enforce this independently, hiding a card here is convenience, not security. */
export default async function ReportsPage() {
  const session = await requireSession();
  const canManage =
    session.roleName === "admin" || session.roleName === "asset_manager";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
        <p className="text-muted-foreground text-sm">
          Excel exports for finance and audit.
          {session.roleName === "viewer" &&
            " Exports include your department only."}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ReportCard
          icon={ClipboardTextIcon}
          title="Asset register"
          description="Every asset with its category, location, department, owner, condition, status, vendor and procurement details. To export a filtered subset, filter on the Assets page and use Export there."
          href="/api/reports/asset-register"
        />
        <AuditTrailReportCard />
        {canManage && (
          <ReportCard
            icon={TrashIcon}
            title="Disposal register"
            description="Every disposed asset with method, value, approver and disposal date, joined to its purchase details."
            href="/api/reports/disposal-register"
          />
        )}
        {canManage && (
          <ReportCard
            icon={TrendDownIcon}
            title="Depreciation summary"
            description="Current book value per asset using the straight-line method, floored at salvage value. Assets missing a purchase date, cost or useful life are listed with a note instead of a value."
            href="/api/reports/depreciation"
          />
        )}
        {canManage && (
          <ReportCard
            icon={SignatureIcon}
            title="Issue form register"
            description="Every equipment issue form with its asset, recipient, status and dates. To export a filtered subset, filter on the Issue forms page and use Export there."
            href="/api/reports/issue-forms"
          />
        )}
        {canManage && (
          <ReportCard
            icon={PlugIcon}
            title="Accessories register"
            description="Every accessory item with its type, serial number, status, condition, the asset it's on and its purchase details, plus stock by type against reorder levels. To export a filtered subset, filter on the Accessories page and use Export there."
            href="/api/reports/accessories"
          />
        )}
      </div>
    </div>
  );
}

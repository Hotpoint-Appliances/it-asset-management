import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import {
  countAuditEvents,
  listAuditEvents,
  listAuditFilterOptions,
  summarizeAuditEvents,
} from "@/lib/db/auditRegister";
import { parseAuditLogFilters, parseAuditPageSize } from "@/lib/audit/register";
import { AuditLogList } from "@/components/audit/AuditLogList";

export const metadata: Metadata = {
  title: "Audit log",
  description:
    "Every change to assets, accessories, users and Settings, and every sign-in: search, filter and export.",
};

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // Unscoped and includes sign-in IPs and failed sign-in emails, so admins only.
  await requireRole(["admin"]);
  const params = await searchParams;
  const filters = parseAuditLogFilters(params);
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = parseAuditPageSize(
    typeof params.pageSize === "string" ? params.pageSize : null,
  );

  const [events, total, summary, options] = await Promise.all([
    listAuditEvents(filters, pageSize, (page - 1) * pageSize),
    countAuditEvents(filters),
    summarizeAuditEvents(filters),
    listAuditFilterOptions(),
  ]);

  // A page past the end (a stale link) goes to the last page rather than showing "no events".
  if (events.length === 0 && total > 0) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "page" || value === undefined) continue;
      (Array.isArray(value) ? value : [value]).forEach((v) =>
        query.append(key, v),
      );
    }
    const lastPage = Math.ceil(total / pageSize);
    if (lastPage > 1) query.set("page", String(lastPage));
    const qs = query.toString();
    redirect(qs ? `/audit-log?${qs}` : "/audit-log");
  }

  return (
    <AuditLogList
      events={events}
      total={total}
      page={page}
      pageSize={pageSize}
      summary={summary}
      options={options}
    />
  );
}

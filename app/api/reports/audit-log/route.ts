import { NextRequest, NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import { parseAuditLogFilters } from "@/lib/audit/register";
import { searchParamsToRecord } from "@/lib/issueForms/register";
import { buildAuditLogWorkbook } from "@/lib/reports/reports";
import { workbookResponse } from "@/lib/reports/workbook";

/** The admin audit log export. Takes the /audit-log query string, so the download is the
 * filtered set on screen, every page of it. Admins only, like the page: it's unscoped and holds
 * sign-in IPs. (The Reports page's Audit trail export, open to every role, is separate.) */
export async function GET(request: NextRequest) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin"]);
  if (forbidden) return forbidden;

  const filters = parseAuditLogFilters(
    searchParamsToRecord(request.nextUrl.searchParams),
  );
  const workbook = await buildAuditLogWorkbook(filters);
  return workbookResponse(workbook, "audit-log");
}

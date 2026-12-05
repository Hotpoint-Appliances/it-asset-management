import { NextRequest, NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import { parseAccessoryFilters } from "@/lib/accessories/register";
import { searchParamsToRecord } from "@/lib/issueForms/register";
import { buildAccessoryRegisterWorkbook } from "@/lib/reports/reports";
import { workbookResponse } from "@/lib/reports/workbook";

/** The accessories register export. Takes the /accessories query string, so the list's Export
 * downloads the filtered set on screen, every page of it. Admin and asset manager, like the
 * Accessories pages. */
export async function GET(request: NextRequest) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin", "asset_manager"]);
  if (forbidden) return forbidden;

  const filters = parseAccessoryFilters(
    searchParamsToRecord(request.nextUrl.searchParams),
  );
  const workbook = await buildAccessoryRegisterWorkbook(filters);
  return workbookResponse(workbook, "accessories");
}

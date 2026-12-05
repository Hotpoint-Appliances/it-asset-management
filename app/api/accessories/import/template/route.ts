import { NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import { loadAccessoryImportLookups } from "@/lib/db/accessoryImport";
import { buildAccessoryImportTemplate } from "@/lib/import/accessoryImport";
import { workbookResponse } from "@/lib/reports/workbook";

/** The accessory import template, built per request so its dropdowns match today's settings. */
export async function GET() {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin", "asset_manager"]);
  if (forbidden) return forbidden;

  const workbook = buildAccessoryImportTemplate(
    await loadAccessoryImportLookups(),
  );
  return workbookResponse(workbook, "accessory-import-template");
}

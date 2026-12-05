import { NextRequest, NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import { AccessoryItemError, importAccessories } from "@/lib/db/accessories";
import { loadAccessoryImportLookups } from "@/lib/db/accessoryImport";
import { isForeignKeyViolation } from "@/lib/db/query";
import { parseAccessoryImportFile } from "@/lib/import/accessoryImport";
import { MAX_IMPORT_BYTES } from "@/lib/import/columns";
import type { ImportCheckResult } from "@/types/assetImport";
import type { AccessoryImportPreviewRow } from "@/types/accessory";
import { scheduleLowStockCheck } from "@/lib/notifications/triggers";

type Result = ImportCheckResult<AccessoryImportPreviewRow>;

function fileProblem(message: string, status = 400) {
  const result: Result = {
    totalRows: 0,
    errors: [{ row: null, column: null, message }],
    warnings: [],
    preview: [],
  };
  return NextResponse.json(result, { status });
}

/** Excel accessory import, like /api/assets/import: `?mode=check` validates the file and returns
 * every problem plus a preview; `?mode=import` re-validates the same file and, only if it's
 * clean, creates every item in stock in one transaction. Admin and asset manager. */
export async function POST(request: NextRequest) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin", "asset_manager"]);
  if (forbidden) return forbidden;

  const mode = request.nextUrl.searchParams.get("mode");
  if (mode !== "check" && mode !== "import") {
    return NextResponse.json(
      { error: "mode must be check or import" },
      { status: 400 },
    );
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return fileProblem("Choose an .xlsx file to import.");
  }
  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return fileProblem(
      "Only .xlsx files can be imported. In Excel, use Save As > Excel Workbook (.xlsx).",
    );
  }
  if (file.size > MAX_IMPORT_BYTES) {
    return fileProblem(
      `The file is larger than ${MAX_IMPORT_BYTES / 1024 / 1024} MB. Split it into smaller files.`,
    );
  }

  const { inputs, ...result } = await parseAccessoryImportFile(
    await file.arrayBuffer(),
    await loadAccessoryImportLookups(),
  );
  if (mode === "check" || result.errors.length) {
    return NextResponse.json(result, {
      status: mode === "import" ? 400 : 200,
    });
  }

  try {
    await importAccessories(
      inputs,
      session.userId,
      `Imported from ${file.name.slice(0, 120)}`,
    );
  } catch (err) {
    if (err instanceof AccessoryItemError) {
      return fileProblem(err.message, err.status);
    }
    if (isForeignKeyViolation(err)) {
      return fileProblem(
        "A type, condition or vendor used in the file was just removed. Nothing was imported; check the file again.",
      );
    }
    throw err;
  }

  scheduleLowStockCheck();
  const imported: Result = { ...result, imported: inputs.length };
  return NextResponse.json(imported, { status: 201 });
}

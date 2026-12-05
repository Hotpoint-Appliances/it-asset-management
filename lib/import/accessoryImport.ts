import ExcelJS from "exceljs";
import { formatLookupName } from "@/lib/badgeVariants";
import { todayIso } from "@/lib/format";
import {
  createWorkbook,
  ISO_DATE_FORMAT,
  KES_FORMAT,
} from "@/lib/reports/workbook";
import {
  findExistingAccessorySerials,
  type AccessoryImportLookups,
} from "@/lib/db/accessoryImport";
import {
  addValidation,
  asDate,
  asMoney,
  asText,
  CellError,
  columnLetter,
  headerKey,
  HEADER_FILL,
  lookupResolver,
  REQUIRED_FILL,
  scalar,
  TEXT_FORMAT,
  type CellScalar,
  type Resolved,
} from "./assetImport";
import {
  ACCESSORY_IMPORT_COLUMNS,
  ACCESSORY_IMPORT_SHEET_NAME,
  MAX_ACCESSORY_IMPORT_ROWS,
  type AccessoryImportColumn,
  type AccessoryImportColumnKey,
  type AccessoryImportLookupKind,
} from "./accessoryColumns";
import type { ImportCheckResult, ImportIssue } from "@/types/assetImport";
import type {
  AccessoryImportPreviewRow,
  ImportedAccessoryInput,
} from "@/types/accessory";

/** Excel import of accessory items (/accessories/import): one row per physical item, created in
 * storage with the next tag. The same contract as the asset import (lib/import/assetImport.ts):
 * a template with dropdowns, then a check that reports every problem before anything is saved. */

const COLUMNS = ACCESSORY_IMPORT_COLUMNS;

const column = (key: AccessoryImportColumnKey) =>
  COLUMNS.find((c) => c.key === key)!;

// ---------------------------------------------------------------------------------------------
// Template
// ---------------------------------------------------------------------------------------------

const LOOKUP_TITLES: Record<AccessoryImportLookupKind, string> = {
  types: "Accessory types",
  conditions: "Conditions",
  vendors: "Vendors",
};

/** The values offered in each dropdown, in display form. Retired types aren't offered. */
function lookupLists(
  lookups: AccessoryImportLookups,
): Record<AccessoryImportLookupKind, string[]> {
  return {
    types: lookups.types.filter((t) => t.isActive).map((t) => t.name),
    conditions: lookups.conditions.map((c) => formatLookupName(c.name)),
    vendors: lookups.vendors
      .map((v) => v.name)
      .sort((a, b) => a.localeCompare(b)),
  };
}

function addInstructionsSheet(workbook: ExcelJS.Workbook) {
  const sheet = workbook.addWorksheet("Instructions");
  sheet.getColumn(1).width = 24;
  sheet.getColumn(2).width = 11;
  sheet.getColumn(3).width = 80;
  sheet.getColumn(4).width = 22;

  const lines: [string, Partial<ExcelJS.Font>?][] = [
    ["Accessory import template", { bold: true, size: 14 }],
    [
      `Generated ${todayIso()} · up to ${MAX_ACCESSORY_IMPORT_ROWS} items per file`,
      { color: { argb: "FF6B7280" } },
    ],
    [""],
    ["How to import", { bold: true, size: 12 }],
    [
      `1. Fill one item per row on the ${ACCESSORY_IMPORT_SHEET_NAME} sheet, starting at row 2: three chargers are three rows. Don't rename the sheet or the column headers.`,
    ],
    [
      "2. Columns marked * are required. Pick Type, Condition and Vendor from the dropdowns; the full lists are on the Lookups sheet.",
    ],
    [
      "3. Save as .xlsx, then on the Accessories > Import page choose the file and select Check file.",
    ],
    [
      "4. Fix every problem listed (by row and column) and check again. Nothing is imported until the whole file is clean.",
    ],
    [
      "5. Select Import. Every row becomes a new item in storage with its own tag (ACC-00001 and so on), in row order.",
    ],
    [""],
    ["Good to know", { bold: true, size: 12 }],
    ["• Matching is not case-sensitive, and blank rows are skipped."],
    [
      "• Imported items go into stock. To put one on an asset, use Edit accessories on the asset's Accessories tab.",
    ],
    [
      "• Dropdown lists reflect the settings when this template was downloaded. If settings change, download a fresh template.",
    ],
    [""],
    ["Columns", { bold: true, size: 12 }],
  ];
  for (const [text, font] of lines) {
    const row = sheet.addRow([text]);
    if (font) row.font = font;
  }

  const header = sheet.addRow([
    "Column",
    "Required",
    "What to enter",
    "Example",
  ]);
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL },
    };
  });
  for (const col of COLUMNS) {
    const row = sheet.addRow([
      col.header,
      col.required ? "Yes" : "",
      col.description,
      col.example,
    ]);
    row.alignment = { vertical: "top", wrapText: true };
  }
}

function addItemsSheet(
  workbook: ExcelJS.Workbook,
  listRanges: Partial<Record<AccessoryImportLookupKind, string>>,
) {
  const sheet = workbook.addWorksheet(ACCESSORY_IMPORT_SHEET_NAME);
  const lastRow = MAX_ACCESSORY_IMPORT_ROWS + 1;
  COLUMNS.forEach((col, i) => {
    sheet.getColumn(i + 1).width = col.width;
    const letter = columnLetter(i + 1);
    const range = `${letter}2:${letter}${lastRow}`;

    const cell = sheet.getCell(1, i + 1);
    cell.value = col.required ? `${col.header} *` : col.header;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: col.required ? REQUIRED_FILL : HEADER_FILL },
    };
    cell.note = col.description;

    const numFmt =
      col.kind === "date"
        ? ISO_DATE_FORMAT
        : col.kind === "money"
          ? KES_FORMAT
          : col.kind === "text"
            ? TEXT_FORMAT // keeps serials like 00123 as typed
            : null;
    if (numFmt) {
      for (let r = 2; r <= lastRow; r++)
        sheet.getCell(r, i + 1).numFmt = numFmt;
    }
    if (col.kind === "date") {
      addValidation(sheet, range, {
        type: "date",
        operator: "greaterThan",
        allowBlank: true,
        formulae: [new Date(Date.UTC(1900, 0, 1))],
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: col.header,
        error: "Enter a date, e.g. 2025-03-14.",
      });
    }
    const list = col.lookup && listRanges[col.lookup];
    if (list) {
      addValidation(sheet, range, {
        type: "list",
        allowBlank: true,
        formulae: [list],
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: col.header,
        error: "That value isn't in the list on the Lookups sheet.",
      });
    }
  });
  sheet.getRow(1).alignment = { vertical: "middle" };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

/** Each list's range on the Lookups sheet (one column per list, in key order). None for an empty
 * list: Excel rejects an empty dropdown source. */
function lookupRanges(
  lists: Record<AccessoryImportLookupKind, string[]>,
): Partial<Record<AccessoryImportLookupKind, string>> {
  const ranges: Partial<Record<AccessoryImportLookupKind, string>> = {};
  (Object.keys(lists) as AccessoryImportLookupKind[]).forEach((kind, i) => {
    const n = lists[kind].length;
    const letter = columnLetter(i + 1);
    if (n) ranges[kind] = `Lookups!$${letter}$2:$${letter}$${n + 1}`;
  });
  return ranges;
}

/** Lookups sheet: the full lists behind the dropdowns. */
function addLookupsSheet(
  workbook: ExcelJS.Workbook,
  lists: Record<AccessoryImportLookupKind, string[]>,
) {
  const sheet = workbook.addWorksheet("Lookups");
  (Object.keys(lists) as AccessoryImportLookupKind[]).forEach((kind, i) => {
    sheet.getColumn(i + 1).width = 28;
    const header = sheet.getCell(1, i + 1);
    header.value = LOOKUP_TITLES[kind];
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL },
    };
    lists[kind].forEach((v, r) => (sheet.getCell(r + 2, i + 1).value = v));
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

export function buildAccessoryImportTemplate(
  lookups: AccessoryImportLookups,
): ExcelJS.Workbook {
  const workbook = createWorkbook();
  const lists = lookupLists(lookups);
  addInstructionsSheet(workbook);
  addItemsSheet(workbook, lookupRanges(lists));
  addLookupsSheet(workbook, lists);
  return workbook;
}

// ---------------------------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------------------------

const COLUMN_BY_HEADER = new Map<string, AccessoryImportColumn>(
  COLUMNS.map((c) => [headerKey(c.header), c]),
);

/** The sheet named "Accessories", else the first whose row 1 has a Type header. */
function findSheet(workbook: ExcelJS.Workbook): ExcelJS.Worksheet | null {
  const named = workbook.worksheets.find(
    (s) =>
      s.name.trim().toLowerCase() === ACCESSORY_IMPORT_SHEET_NAME.toLowerCase(),
  );
  if (named) return named;
  return (
    workbook.worksheets.find((s) => {
      let found = false;
      s.getRow(1).eachCell((cell) => {
        const v = cell.value;
        if (typeof v === "string" && headerKey(v) === "type") found = true;
      });
      return found;
    }) ?? null
  );
}

interface ParsedRow {
  row: number;
  values: Partial<Record<AccessoryImportColumnKey, CellScalar>>;
}

export interface AccessoryImportOutcome extends ImportCheckResult<AccessoryImportPreviewRow> {
  /** Ready-to-insert items, only meaningful when `errors` is empty. */
  inputs: ImportedAccessoryInput[];
}

function fileError(message: string): AccessoryImportOutcome {
  return {
    totalRows: 0,
    errors: [{ row: null, column: null, message }],
    warnings: [],
    preview: [],
    inputs: [],
  };
}

/** Reads and validates an accessory import file against current settings and existing serials.
 * The caller creates `inputs` only when `errors` is empty, so an import is all-or-nothing. */
export async function parseAccessoryImportFile(
  buffer: ArrayBuffer,
  lookups: AccessoryImportLookups,
): Promise<AccessoryImportOutcome> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    return fileError(
      "The file couldn't be read as an Excel workbook. Save it as .xlsx (Excel Workbook) and try again.",
    );
  }

  const sheet = findSheet(workbook);
  if (!sheet) {
    return fileError(
      `No "${ACCESSORY_IMPORT_SHEET_NAME}" sheet found. Use the accessory import template and keep its sheet and column names.`,
    );
  }

  const warnings: ImportIssue[] = [];
  const columnIndex = new Map<AccessoryImportColumnKey, number>();
  const headerProblems: string[] = [];
  sheet.getRow(1).eachCell((cell, colNumber) => {
    let text: string;
    try {
      text = asText(scalar(cell.value) ?? "");
    } catch {
      return;
    }
    if (!text) return;
    const col = COLUMN_BY_HEADER.get(headerKey(text));
    if (!col) {
      warnings.push({
        row: null,
        column: text,
        message: `Column "${text}" isn't part of the template and will be ignored`,
      });
    } else if (columnIndex.has(col.key)) {
      headerProblems.push(`Column "${col.header}" appears more than once`);
    } else {
      columnIndex.set(col.key, colNumber);
    }
  });
  const missing = COLUMNS.filter((c) => c.required && !columnIndex.has(c.key));
  if (missing.length) {
    headerProblems.push(
      `Missing required column${missing.length === 1 ? "" : "s"}: ${missing
        .map((c) => c.header)
        .join(", ")}`,
    );
  }
  if (headerProblems.length) {
    return {
      ...fileError(headerProblems[0]),
      errors: headerProblems.map((message) => ({
        row: null,
        column: null,
        message,
      })),
      warnings,
    };
  }

  const errors: ImportIssue[] = [];
  const parsed: ParsedRow[] = [];
  sheet.eachRow({ includeEmpty: false }, (excelRow, rowNumber) => {
    if (rowNumber === 1) return;
    const values: ParsedRow["values"] = {};
    let hasData = false;
    for (const [key, index] of columnIndex) {
      try {
        const v = scalar(excelRow.getCell(index).value);
        values[key] = v;
        if (v !== null) hasData = true;
      } catch (err) {
        hasData = true;
        errors.push({
          row: rowNumber,
          column: column(key).header,
          message: (err as Error).message,
        });
      }
    }
    if (hasData) parsed.push({ row: rowNumber, values });
  });

  if (!parsed.length) {
    return {
      ...fileError(`The ${sheet.name} sheet has no items to import.`),
      warnings,
    };
  }
  if (parsed.length > MAX_ACCESSORY_IMPORT_ROWS) {
    return {
      ...fileError(
        `The file has ${parsed.length} items; the limit is ${MAX_ACCESSORY_IMPORT_ROWS} per import. Split it into smaller files.`,
      ),
      totalRows: parsed.length,
      warnings,
    };
  }

  const resolveType = lookupResolver(lookups.types, "accessory type");
  const resolvers = {
    conditions: lookupResolver(lookups.conditions, "condition"),
    vendors: lookupResolver(lookups.vendors, "vendor"),
  };
  const typeActive = new Map(lookups.types.map((t) => [t.id, t.isActive]));
  const today = todayIso();

  const inputs: ImportedAccessoryInput[] = [];
  const preview: AccessoryImportPreviewRow[] = [];
  const inputRows: number[] = [];

  for (const { row, values } of parsed) {
    const rowErrors: ImportIssue[] = [];
    const fail = (key: AccessoryImportColumnKey, message: string) =>
      rowErrors.push({ row, column: column(key).header, message });
    // Cells that already failed to read (Excel errors) aren't re-reported.
    const unreadable = new Set(
      errors.filter((e) => e.row === row).map((e) => e.column),
    );

    function get<T>(
      key: AccessoryImportColumnKey,
      convert: (v: CellScalar) => T,
    ): T | null {
      const col = column(key);
      const v = values[key] ?? null;
      if (v === null) {
        if (col.required && !unreadable.has(col.header))
          fail(key, `${col.header} is required`);
        return null;
      }
      try {
        const out = convert(v);
        if (
          typeof out === "string" &&
          col.maxLength &&
          out.length > col.maxLength
        ) {
          fail(
            key,
            `Must be ${col.maxLength} characters or fewer (has ${out.length})`,
          );
          return null;
        }
        return out;
      } catch (err) {
        if (err instanceof CellError) {
          fail(key, err.message);
          return null;
        }
        throw err;
      }
    }

    function lookup(
      key: AccessoryImportColumnKey,
      resolve: (v: string) => Resolved,
    ) {
      const text = get(key, asText);
      if (text === null) return null;
      const r = resolve(text);
      if (!r.ok) {
        fail(key, r.error);
        return null;
      }
      return r;
    }

    const type = lookup("type", resolveType);
    if (type && !typeActive.get(type.id)) {
      fail(
        "type",
        `${type.label} is retired. Reactivate it under Settings → Accessory types first`,
      );
    }
    const serialNumber = get("serialNumber", asText);
    const condition = lookup("condition", resolvers.conditions);
    const vendor = lookup("vendor", resolvers.vendors);
    const invoiceNumber = get("invoiceNumber", asText);
    const purchaseDate = get("purchaseDate", asDate);
    const purchaseCost = get("purchaseCost", asMoney);
    const warrantyExpiry = get("warrantyExpiry", asDate);
    const notes = get("notes", asText);

    if (purchaseDate && purchaseDate > today) {
      fail("purchaseDate", "Purchase date can't be in the future");
    }
    if (purchaseDate && warrantyExpiry && warrantyExpiry < purchaseDate) {
      fail(
        "warrantyExpiry",
        "Warranty expiry can't be before the purchase date",
      );
    }

    errors.push(...rowErrors);
    if (rowErrors.length || unreadable.size || !type || !condition) continue;

    inputs.push({
      typeId: type.id,
      serialNumber,
      conditionId: condition.id,
      vendorId: vendor?.id ?? null,
      invoiceNumber,
      purchaseDate,
      purchaseCost,
      warrantyExpiry,
      notes,
    });
    inputRows.push(row);
    preview.push({
      row,
      type: type.label,
      serialNumber,
      condition: condition.label,
      vendor: vendor?.label ?? null,
      invoiceNumber,
      purchaseDate,
      purchaseCost,
    });
  }

  // Serial numbers: unique in the file and among live items, not case-sensitive.
  const serialRows = new Map<string, number[]>();
  for (const { row, values } of parsed) {
    const v = values.serialNumber;
    if (v === null || v === undefined) continue;
    const k = asText(v).toLowerCase();
    serialRows.set(k, [...(serialRows.get(k) ?? []), row]);
  }
  const serialHeader = column("serialNumber").header;
  for (const rows of serialRows.values()) {
    if (rows.length < 2) continue;
    for (const r of rows) {
      errors.push({
        row: r,
        column: serialHeader,
        message: `Duplicate serial number in this file (also on row ${rows.filter((x) => x !== r).join(", ")})`,
      });
    }
  }
  const existing = await findExistingAccessorySerials([...serialRows.keys()]);
  for (const [serial, rows] of serialRows) {
    const tag = existing.get(serial);
    if (!tag) continue;
    for (const r of rows) {
      errors.push({
        row: r,
        column: serialHeader,
        message: `Serial number is already on ${tag}`,
      });
    }
  }

  const order = (header: string | null) =>
    COLUMNS.findIndex((c) => c.header === header);
  const byPosition = (a: ImportIssue, b: ImportIssue) =>
    (a.row ?? 0) - (b.row ?? 0) || order(a.column) - order(b.column);
  errors.sort(byPosition);
  warnings.sort(byPosition);

  // Rows that only failed the serial checks drop out of the preview too.
  const badRows = new Set(errors.map((e) => e.row));
  const keep = inputRows.map((r) => !badRows.has(r));
  return {
    totalRows: parsed.length,
    errors,
    warnings,
    preview: preview.filter((_, i) => keep[i]),
    inputs: inputs.filter((_, i) => keep[i]),
  };
}

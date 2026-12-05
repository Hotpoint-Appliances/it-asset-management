/** The accessory import's column contract, shared by the template and parser
 * (lib/import/accessoryImport.ts) and the import page. No exceljs here: the page is a client
 * component. One row is one physical item, received into stock. */

export type AccessoryImportColumnKey =
  | "type"
  | "serialNumber"
  | "condition"
  | "vendor"
  | "invoiceNumber"
  | "purchaseDate"
  | "purchaseCost"
  | "warrantyExpiry"
  | "notes";

/** Which Lookups-sheet list a column's values come from. */
export type AccessoryImportLookupKind = "types" | "conditions" | "vendors";

export interface AccessoryImportColumn {
  key: AccessoryImportColumnKey;
  header: string;
  required: boolean;
  kind: "text" | "lookup" | "date" | "money";
  lookup?: AccessoryImportLookupKind;
  /** Matches the DB column's length, so an over-long value is a row error, not a 500. */
  maxLength?: number;
  width: number;
  description: string;
  example: string;
}

export const ACCESSORY_IMPORT_COLUMNS: AccessoryImportColumn[] = [
  {
    key: "type",
    header: "Type",
    required: true,
    kind: "lookup",
    lookup: "types",
    width: 22,
    description:
      "An active accessory type from Settings → Accessory types (see the Lookups sheet).",
    example: "Charger",
  },
  {
    key: "serialNumber",
    header: "Serial number",
    required: false,
    kind: "text",
    maxLength: 100,
    width: 22,
    description:
      "Optional. Must not already be on another accessory or appear twice in the file (not case-sensitive).",
    example: "CN-0X1234",
  },
  {
    key: "condition",
    header: "Condition",
    required: true,
    kind: "lookup",
    lookup: "conditions",
    width: 14,
    description:
      "From the list. Items in bad condition or worse are recorded but don't count as stock.",
    example: "Good",
  },
  {
    key: "vendor",
    header: "Vendor",
    required: false,
    kind: "lookup",
    lookup: "vendors",
    width: 22,
    description: "Optional. A vendor from Settings → Vendors.",
    example: "",
  },
  {
    key: "invoiceNumber",
    header: "Invoice number",
    required: false,
    kind: "text",
    maxLength: 100,
    width: 18,
    description: "Optional.",
    example: "INV-2025-0187",
  },
  {
    key: "purchaseDate",
    header: "Purchase date",
    required: false,
    kind: "date",
    width: 15,
    description:
      "An Excel date, or text as YYYY-MM-DD. Can't be in the future.",
    example: "2025-03-14",
  },
  {
    key: "purchaseCost",
    header: "Unit cost (KES)",
    required: false,
    kind: "money",
    width: 16,
    description: "The cost of this one item in KES, 0 or more.",
    example: "4500",
  },
  {
    key: "warrantyExpiry",
    header: "Warranty expiry",
    required: false,
    kind: "date",
    width: 15,
    description:
      "An Excel date, or text as YYYY-MM-DD. Can't be before the purchase date.",
    example: "2026-03-14",
  },
  {
    key: "notes",
    header: "Notes",
    required: false,
    kind: "text",
    maxLength: 2000,
    width: 36,
    description: "Anything else worth recording.",
    example: "",
  },
];

export const ACCESSORY_IMPORT_SHEET_NAME = "Accessories";
export const MAX_ACCESSORY_IMPORT_ROWS = 1000;

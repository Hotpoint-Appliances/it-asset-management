"use client";

import {
  ExcelImport,
  type ImportPreviewColumn,
} from "@/components/shared/ExcelImport";
import {
  ACCESSORY_IMPORT_COLUMNS,
  MAX_ACCESSORY_IMPORT_ROWS,
} from "@/lib/import/accessoryColumns";
import { MAX_IMPORT_BYTES } from "@/lib/import/columns";
import { formatCurrency, formatDate } from "@/lib/format";
import type { AccessoryImportPreviewRow } from "@/types/accessory";

const none = <span className="text-muted-foreground">N/A</span>;

const PREVIEW: ImportPreviewColumn<AccessoryImportPreviewRow>[] = [
  { header: "Type", cell: (p) => p.type, className: "font-medium" },
  {
    header: "Serial no.",
    cell: (p) => p.serialNumber ?? none,
    className: "font-mono text-sm whitespace-nowrap",
  },
  {
    header: "Condition",
    cell: (p) => p.condition,
    className: "whitespace-nowrap",
  },
  { header: "Vendor", cell: (p) => p.vendor ?? none },
  {
    header: "Invoice",
    cell: (p) => p.invoiceNumber ?? none,
    className: "whitespace-nowrap",
  },
  {
    header: "Purchased",
    cell: (p) => (p.purchaseDate ? formatDate(p.purchaseDate) : none),
    className: "whitespace-nowrap",
  },
  {
    header: "Unit cost",
    cell: (p) =>
      p.purchaseCost === null ? none : formatCurrency(p.purchaseCost),
    className: "whitespace-nowrap tabular-nums",
  },
];

/** Excel accessory import (Accessories > Import): one row per item, all received into stock. */
export function AccessoryImport() {
  return (
    <ExcelImport
      endpoint="/api/accessories/import"
      templateHref="/api/accessories/import/template"
      templateDescription="Fill one item per row on its Accessories sheet. Its Instructions sheet explains every column, and the dropdowns list your current accessory types, conditions and vendors."
      guidance={
        <>
          <li>
            One row is one item: three chargers are three rows. Type and
            Condition are required.
          </li>
          <li>
            Serial numbers are optional, but must be new: not already on another
            accessory and not repeated in the file.
          </li>
          <li>
            Dates as Excel dates or YYYY-MM-DD text. Up to{" "}
            {MAX_ACCESSORY_IMPORT_ROWS} items and{" "}
            {MAX_IMPORT_BYTES / 1024 / 1024} MB per file.
          </li>
          <li>
            Every item gets the next tag and goes into storage. To put one on an
            asset, use <span className="text-foreground">Edit accessories</span>{" "}
            on the asset&apos;s Accessories tab.
          </li>
        </>
      }
      columns={ACCESSORY_IMPORT_COLUMNS}
      previewColumns={PREVIEW}
      noun={["item", "items"]}
      doneHref="/accessories"
    />
  );
}

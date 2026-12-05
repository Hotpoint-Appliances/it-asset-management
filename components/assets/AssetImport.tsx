"use client";

import {
  ExcelImport,
  type ImportPreviewColumn,
} from "@/components/shared/ExcelImport";
import {
  IMPORT_COLUMNS,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
} from "@/lib/import/columns";
import type { ImportPreviewRow } from "@/types/assetImport";

const PREVIEW: ImportPreviewColumn<ImportPreviewRow>[] = [
  {
    header: "Asset tag",
    cell: (p) => p.assetTag,
    className: "font-medium whitespace-nowrap",
  },
  { header: "Name", cell: (p) => p.name, className: "min-w-40" },
  {
    header: "Category",
    cell: (p) => p.category,
    className: "whitespace-nowrap",
  },
  {
    header: "Location",
    cell: (p) => p.location,
    className: "whitespace-nowrap",
  },
  {
    header: "Department",
    cell: (p) => p.department,
    className: "whitespace-nowrap",
  },
  { header: "Owner", cell: (p) => p.owner, className: "min-w-40" },
  {
    header: "Condition",
    cell: (p) => p.condition,
    className: "whitespace-nowrap",
  },
  { header: "Status", cell: (p) => p.status, className: "whitespace-nowrap" },
];

/** Excel asset import (Assets > Import). */
export function AssetImport() {
  return (
    <ExcelImport
      endpoint="/api/assets/import"
      templateHref="/api/assets/import/template"
      templateDescription="Fill one asset per row on its Assets sheet. Its Instructions sheet explains every column, and the dropdowns list your current categories, locations, departments and other settings."
      guidance={
        <>
          <li>
            Columns marked * are required. Each asset needs an owner: an{" "}
            <span className="text-foreground">Assigned user email</span> (a
            system user) or an{" "}
            <span className="text-foreground">Owner name</span>, not both.
          </li>
          <li>
            Asset tags must be new: not already in the system and not repeated
            in the file.
          </li>
          <li>
            Dates as Excel dates or YYYY-MM-DD text. Up to {MAX_IMPORT_ROWS}{" "}
            assets and {MAX_IMPORT_BYTES / 1024 / 1024} MB per file.
          </li>
          <li>
            Images, attachments and accessories aren&apos;t imported; add them
            on each asset&apos;s page. Imported assets don&apos;t send
            assignment notifications.
          </li>
        </>
      }
      columns={IMPORT_COLUMNS}
      previewColumns={PREVIEW}
      noun={["asset", "assets"]}
      doneHref="/assets?sort=updated&dir=desc"
    />
  );
}

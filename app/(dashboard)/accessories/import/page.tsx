import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { AccessoryImport } from "@/components/accessories/AccessoryImport";

export const metadata: Metadata = {
  title: "Import accessories",
  description:
    "Bulk-add accessory items to stock from a filled-in Excel template, checked in full before anything is saved.",
};

export default async function ImportAccessoriesPage() {
  await requireRole(["admin", "asset_manager"]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Import accessories
        </h1>
        <p className="text-muted-foreground text-sm">
          Add many accessory items to stock at once from an Excel file.
        </p>
      </div>
      <AccessoryImport />
    </div>
  );
}

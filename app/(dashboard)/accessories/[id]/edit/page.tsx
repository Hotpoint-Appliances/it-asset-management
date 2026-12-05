import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import {
  getAccessoryItem,
  listAccessoryFilterOptions,
} from "@/lib/db/accessories";
import { AccessoryEditForm } from "@/components/accessories/AccessoryEditForm";

export const metadata: Metadata = {
  title: "Edit accessory",
  description:
    "Change an accessory's serial number, status, condition, vendor and purchase details.",
};

export default async function EditAccessoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole(["admin", "asset_manager"]);
  const { id } = await params;
  const [item, options] = await Promise.all([
    getAccessoryItem(id),
    listAccessoryFilterOptions(),
  ]);
  if (!item) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-muted-foreground font-mono text-xs">{item.tag}</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          Edit {item.typeName}
        </h1>
        <p className="text-muted-foreground text-sm">
          Each change is kept in the accessory&apos;s history.
        </p>
      </div>
      <AccessoryEditForm
        item={item}
        statuses={options.statuses}
        conditions={options.conditions}
        vendors={options.vendors}
      />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@phosphor-icons/react/ssr";
import { requireRole } from "@/lib/auth/session";
import { getAssetForPage } from "@/lib/db/assets";
import {
  listAssetAccessoryItems,
  listStockForPicking,
} from "@/lib/db/assetAccessories";
import { canEditAccessories } from "@/lib/assetAccessories";
import { formatLookupName } from "@/lib/badgeVariants";
import { AssetAccessoriesForm } from "@/components/assets/AssetAccessoriesForm";

export const metadata: Metadata = {
  title: "Edit accessories",
  description:
    "Add accessories from stock to an asset, or return them to stock.",
};

export default async function EditAssetAccessoriesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["admin", "asset_manager"]);
  const { id } = await params;
  const asset = await getAssetForPage(id, session);
  if (!asset) notFound();
  const editable = canEditAccessories(asset.statusName);
  const [attached, stock] = await Promise.all([
    listAssetAccessoryItems(id),
    editable ? listStockForPicking() : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link
        href={`/assets/${id}?tab=accessories`}
        className="text-muted-foreground hover:text-foreground inline-flex min-h-11 w-fit items-center gap-1.5 text-sm sm:min-h-0"
      >
        <ArrowLeftIcon weight="bold" aria-hidden="true" className="h-4 w-4" />
        Back to {asset.assetTag}
      </Link>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">
          Edit accessories
        </h1>
        <p className="text-muted-foreground text-sm break-words">
          {asset.assetTag} - {asset.name}. Items you remove go back to stock.
        </p>
      </div>
      {editable ? (
        <AssetAccessoriesForm assetId={id} attached={attached} stock={stock} />
      ) : (
        <p role="alert" className="text-sm">
          Accessories can&apos;t be changed while the asset is{" "}
          {formatLookupName(asset.statusName)}.
        </p>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSession, requireRole } from "@/lib/auth/session";
import { getAssetForPage } from "@/lib/db/assets";
import { listCategories } from "@/lib/db/categories";
import { listLocations } from "@/lib/db/locations";
import { listDepartments } from "@/lib/db/departments";
import { listVendors } from "@/lib/db/vendors";
import { listAssetConditions } from "@/lib/db/assetConditions";
import { listAssetStatuses } from "@/lib/db/assetStatuses";
import { listAccessoryTypes } from "@/lib/db/accessoryTypes";
import { listSpecificationOptions } from "@/lib/db/specificationOptions";
import { listAssetAccessories } from "@/lib/db/assetAccessories";
import { AssetForm } from "@/components/assets/AssetForm";
import { EditAssetNotice } from "@/components/assets/EditAssetNotice";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const session = await getSession();
  if (!session) return {};
  const asset = await getAssetForPage((await params).id, session);
  if (!asset) return { title: "Asset not found" };
  return {
    title: `Edit ${asset.assetTag}`,
    description: `Edit the details of ${asset.name}.`,
  };
}

export default async function EditAssetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["admin", "asset_manager"]);
  const { id } = await params;
  const asset = await getAssetForPage(id, session);
  if (!asset) notFound();
  if (asset.statusName === "disposed") notFound();

  const [
    categories,
    locations,
    departments,
    vendors,
    conditions,
    statuses,
    accessoryCatalog,
    specificationOptions,
    accessories,
  ] = await Promise.all([
    listCategories(),
    listLocations(),
    listDepartments(500, 0),
    listVendors(500, 0),
    listAssetConditions(),
    listAssetStatuses(),
    listAccessoryTypes({ activeOnly: true }),
    listSpecificationOptions(),
    listAssetAccessories(id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Edit asset</h1>
        <p className="text-muted-foreground text-sm">
          {asset.assetTag} - {asset.name}
        </p>
      </div>
      <EditAssetNotice />
      <AssetForm
        mode="edit"
        asset={asset}
        categories={categories}
        locations={locations}
        departments={departments.items}
        vendors={vendors.items}
        conditions={conditions}
        statuses={statuses}
        accessoryCatalog={accessoryCatalog}
        specificationOptions={specificationOptions}
        accessories={accessories}
      />
    </div>
  );
}

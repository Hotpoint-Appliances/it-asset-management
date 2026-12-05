import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSession, requireRole } from "@/lib/auth/session";
import { getAccessoryItem, listAccessoryAudit } from "@/lib/db/accessories";
import { AccessoryDetail } from "@/components/accessories/AccessoryDetail";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  // Staff-only like the page, so a viewer's tab title doesn't name the item.
  const session = await getSession();
  if (session?.roleName !== "admin" && session?.roleName !== "asset_manager")
    return {};
  const item = await getAccessoryItem((await params).id);
  if (!item) return { title: "Accessory not found" };
  return {
    title: item.tag,
    description: `${item.typeName}: status, purchase details and history.`,
  };
}

export default async function AccessoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(["admin", "asset_manager"]);
  const { id } = await params;
  const item = await getAccessoryItem(id);
  if (!item) notFound();
  const history = await listAccessoryAudit(id);

  return (
    <AccessoryDetail
      item={item}
      history={history}
      isAdmin={session.roleName === "admin"}
    />
  );
}

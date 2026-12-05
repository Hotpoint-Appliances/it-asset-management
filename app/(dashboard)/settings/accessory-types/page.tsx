import type { Metadata } from "next";
import { listAccessoryTypes } from "@/lib/db/accessoryTypes";
import { AccessoryTypesManager } from "./AccessoryTypesManager";

export const metadata: Metadata = {
  title: "Accessory types",
  description:
    "Manage the kinds of accessory you stock and attach to assets, and their reorder levels.",
};

export default async function AccessoryTypesPage() {
  const types = await listAccessoryTypes();
  return <AccessoryTypesManager initialTypes={types} />;
}

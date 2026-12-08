import type { Metadata } from "next";
import { listSpecificationOptions } from "@/lib/db/specificationOptions";
import { SpecificationsManager } from "./SpecificationsManager";

export const metadata: Metadata = {
  title: "Specifications",
  description:
    "Manage the RAM, storage, processor and operating system options an asset's specifications are picked from.",
};

export default async function SpecificationsPage() {
  const options = await listSpecificationOptions();
  return <SpecificationsManager initialOptions={options} />;
}

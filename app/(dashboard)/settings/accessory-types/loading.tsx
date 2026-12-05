import { SettingsTableSkeleton } from "@/components/skeletons/SettingsSkeletons";

export default function AccessoryTypesLoading() {
  return (
    <SettingsTableSkeleton
      columns={[
        { header: "Name" },
        { header: "Description" },
        { header: "Status", cell: "badge" },
        { header: "In stock" },
        { header: "Attached" },
        { header: "Actions", cell: "actions", actions: 2 },
      ]}
    />
  );
}

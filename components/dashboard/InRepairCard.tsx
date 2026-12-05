import Link from "next/link";
import { WrenchIcon } from "@phosphor-icons/react/ssr";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { formatRelativeTime } from "@/lib/format";
import type { AssetInRepairItem } from "@/types/dashboard";
import { ViewAll } from "./ListFooter";

/** The most recent in-repair assets; `total` (the "In repair" tile's count) adds a "View all" link
 * to the assets list filtered to `href` when the list is cut short. */
export function InRepairCard({
  items,
  total,
  href,
}: {
  items: AssetInRepairItem[];
  total: number;
  href?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Assets in repair</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col pt-0">
        {items.length === 0 ? (
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <WrenchIcon weight="bold" className="h-4 w-4" />
            Nothing is in repair right now.
          </div>
        ) : (
          <ul className="divide-border flex flex-col divide-y">
            {items.map((item) => (
              <li key={item.assetId}>
                <Link
                  href={`/assets/${item.assetId}`}
                  className="hover:bg-muted/50 focus-visible:ring-ring -mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {item.assetName}
                    </span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {item.assetTag}
                      {item.vendorName ? ` · ${item.vendorName}` : ""} · started{" "}
                      {formatRelativeTime(item.since)}
                    </span>
                  </span>
                  {item.maintenanceType ? (
                    <Badge variant="warning" className="shrink-0 capitalize">
                      {item.maintenanceType}
                    </Badge>
                  ) : (
                    <Badge variant="neutral" className="shrink-0">
                      No record
                    </Badge>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {href && total > items.length && <ViewAll href={href} total={total} />}
      </CardContent>
    </Card>
  );
}

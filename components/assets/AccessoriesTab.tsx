import Link from "next/link";
import { PencilSimpleIcon, PlugIcon } from "@phosphor-icons/react/ssr";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/Table";
import { EmptyState } from "@/components/shared/EmptyState";
import { canEditAccessories } from "@/lib/assetAccessories";
import { conditionBadgeVariant, formatLookupName } from "@/lib/badgeVariants";
import type { AttachedAccessory } from "@/types/accessory";

/** Accessories tab on the asset detail page: every item attached, for everyone. Admins and asset
 * managers open each item, and change the list on /assets/[id]/accessories/edit while the
 * status allows it (docs/asset-lifecycle-flow.md rule 8). */
export function AccessoriesTab({
  assetId,
  statusName,
  items,
  canManage,
}: {
  assetId: string;
  statusName: string;
  items: AttachedAccessory[];
  canManage: boolean;
}) {
  const editable = canEditAccessories(statusName);

  return (
    <div className="flex flex-col gap-3">
      {canManage && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {editable ? (
            <Link
              href={`/assets/${assetId}/accessories/edit`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <PencilSimpleIcon weight="bold" className="h-4 w-4" />
              Edit accessories
            </Link>
          ) : (
            <p className="text-muted-foreground text-sm">
              Accessories can&apos;t be changed while the asset is{" "}
              {formatLookupName(statusName)}.
            </p>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={PlugIcon}
          title="No accessories"
          description="Accessories attached to this asset will appear here."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tag</TableHead>
              <TableHead>Type</TableHead>
              <TableHead className="whitespace-nowrap">Serial no.</TableHead>
              <TableHead>Condition</TableHead>
              <TableHead>Notes</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-mono text-sm whitespace-nowrap">
                  {canManage ? (
                    <Link
                      href={`/accessories/${item.id}`}
                      className="text-primary hover:underline"
                    >
                      {item.tag}
                    </Link>
                  ) : (
                    item.tag
                  )}
                </TableCell>
                <TableCell className="font-medium">
                  <span className="flex flex-wrap items-center gap-2">
                    {item.typeName}
                    {!item.typeActive && (
                      <Badge variant="neutral">Retired</Badge>
                    )}
                  </span>
                </TableCell>
                <TableCell className="font-mono text-sm whitespace-nowrap">
                  {item.serialNumber ?? (
                    <span className="text-muted-foreground font-sans">N/A</span>
                  )}
                </TableCell>
                <TableCell>
                  <span className="flex flex-wrap gap-1.5">
                    <Badge variant={conditionBadgeVariant(item.conditionName)}>
                      {formatLookupName(item.conditionName)}
                    </Badge>
                    {/* Attached items are normally active; lost or disposed ones say so. */}
                    {item.statusName !== "active" && (
                      <Badge variant="neutral">
                        {formatLookupName(item.statusName)}
                      </Badge>
                    )}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {item.notes ?? "N/A"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { isLowStock } from "@/lib/accessories/stock";
import { cn } from "@/lib/utils";
import type { AccessoryType } from "@/types/accessory";

/** Stock against reorder level, one row per active accessory type (Accessories dashboard). The
 * bar is the stock; the tick is the reorder level. Each row opens the type's in-stock items. Low
 * types say so in words as well as color. */
export function StockLevelsCard({
  types,
  className,
}: {
  types: AccessoryType[];
  className?: string;
}) {
  const max = Math.max(
    1,
    ...types.map((t) => Math.max(t.inStock, t.reorderLevel ?? 0)),
  );
  return (
    <Card id="stock-levels" className={cn("scroll-mt-20", className)}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Stock vs reorder level</CardTitle>
        <p className="text-muted-foreground text-xs">
          In stock: in storage, not on an asset, and not in bad or worse
          condition. The tick marks the reorder level.
        </p>
      </CardHeader>
      <CardContent className="pt-0">
        {types.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No accessory types yet. Add them under Settings → Accessory types.
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {types.map((t) => {
              const low = isLowStock(t);
              return (
                <li key={t.id}>
                  <Link
                    href={`/accessories?type=${t.id}&availability=in_stock`}
                    className="hover:bg-muted/50 focus-visible:ring-ring -mx-2 grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 rounded-md px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none sm:grid-cols-[minmax(0,10rem)_1fr_auto]"
                  >
                    <span className="truncate">{t.name}</span>
                    <div className="bg-muted relative h-2.5 rounded-full">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          low ? "bg-warning" : "bg-primary",
                        )}
                        style={{ width: `${(t.inStock / max) * 100}%` }}
                      />
                      {t.reorderLevel !== null && (
                        <div
                          aria-hidden="true"
                          className="bg-foreground absolute -top-1 h-4.5 w-0.5 rounded-full"
                          style={{
                            left: `calc(${(t.reorderLevel / max) * 100}% - 1px)`,
                          }}
                        />
                      )}
                    </div>
                    <span className="flex items-center justify-end gap-2 text-right whitespace-nowrap">
                      <span className="tabular-nums">
                        {t.inStock}
                        <span className="text-muted-foreground text-xs">
                          {t.reorderLevel !== null
                            ? ` / reorder ${t.reorderLevel}`
                            : " / no level"}
                        </span>
                      </span>
                      {low && <Badge variant="warning">Low</Badge>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import type { CountByName } from "@/types/dashboard";

export interface BarItem extends CountByName {
  /** Tailwind background class for the bar; defaults to the accent color. */
  barClass?: string;
  /** Makes the row a link into the assets list filtered to this bucket. */
  href?: string;
}

/** Hand-rolled horizontal bar chart (plain CSS; a ranking doesn't need Recharts):
 * one row per bucket with the exact count printed beside the bar, so the chart never depends on
 * color or bar length alone to be read. Every bucket is listed, and a long list scrolls inside the
 * card rather than growing it or dropping rows. Side by side (lg+) the list fills whatever height
 * the row's other cards give it, never less than about six rows;
 * stacked (one column), it stops at about eight rows. */
export function BarBreakdown({
  title,
  items,
  emptyText = "No assets yet.",
}: {
  title: string;
  items: BarItem[];
  emptyText?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="relative flex-1 pt-0 lg:min-h-48">
        {items.every((i) => i.count === 0) ? (
          <p className="text-muted-foreground text-sm">{emptyText}</p>
        ) : (
          // On lg+ the list is out of flow, pinned to the content box (inset by the card's p-6, less
          // the 0.5rem the rows' hover background and focus ring need inside the scroller, which
          // clips on both axes), so its length never sets the row's height.
          <ul className="scroll-area-thin -m-2 flex max-h-72 flex-col gap-2.5 overflow-y-auto p-2 lg:absolute lg:inset-x-4 lg:top-[-0.5rem] lg:bottom-4 lg:m-0 lg:max-h-none">
            {items.map((item) => {
              const row = (
                <div className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3 text-sm">
                  <span className="truncate capitalize">
                    {item.name.replace(/_/g, " ")}
                  </span>
                  <div className="bg-muted h-2.5 overflow-clip rounded-full">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        item.barClass ?? "bg-primary",
                      )}
                      style={{ width: `${(item.count / max) * 100}%` }}
                    />
                  </div>
                  <span className="text-right tabular-nums">{item.count}</span>
                </div>
              );
              return (
                <li key={item.id}>
                  {item.href ? (
                    <Link
                      href={item.href}
                      className="hover:bg-muted/50 focus-visible:ring-ring -mx-2 block rounded-md px-2 py-0.5 focus-visible:ring-2 focus-visible:outline-none"
                    >
                      {row}
                    </Link>
                  ) : (
                    row
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

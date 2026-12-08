import type * as React from "react";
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

/** Rows a long list shows at least, side by side, before it scrolls. */
const MIN_ROWS = 6;

/** Hand-rolled horizontal bar chart (plain CSS; a ranking doesn't need Recharts):
 * one row per bucket with the exact count printed beside the bar, so the chart never depends on
 * color or bar length alone to be read. Every bucket is listed, and a long list scrolls inside the
 * card rather than growing it or dropping rows. Side by side (lg+) the list fills whatever height
 * the row's other cards give it, and asks for at least its own rows (up to MIN_ROWS) so a short
 * list next to short cards leaves no gap; stacked (one column), it stops at about eight rows. */
export function BarBreakdown({
  title,
  items,
  emptyText = "No assets yet.",
  caption,
  capitalize = true,
}: {
  title: string;
  items: BarItem[];
  emptyText?: string;
  /** A line under the title. */
  caption?: string;
  /** Title-cases names (lookup names like in_repair). Off for names shown as written, such as
   * specification options ("Intel Core i5"). */
  capitalize?: boolean;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  const empty = items.every((i) => i.count === 0);
  // Side by side, the card asks for room for its own rows, up to MIN_ROWS: each row is 1.5rem with
  // a 0.625rem gap, plus the content's 1.5rem bottom padding. Beyond that it fills the row and
  // scrolls.
  const rows = empty ? 0 : Math.min(items.length, MIN_ROWS);
  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        {caption && <p className="text-muted-foreground text-xs">{caption}</p>}
      </CardHeader>
      <CardContent
        className="relative flex-1 pt-0 lg:min-h-[calc(var(--rows)*2.125rem+0.875rem)]"
        style={{ "--rows": rows } as React.CSSProperties}
      >
        {empty ? (
          <p className="text-muted-foreground text-sm">{emptyText}</p>
        ) : (
          // On lg+ the list is out of flow, pinned to the content box (inset by the card's p-6, less
          // the 0.5rem the rows' hover background and focus ring need inside the scroller, which
          // clips on both axes), so its length never sets the row's height.
          <ul className="scroll-area-thin -m-2 flex max-h-72 flex-col gap-2.5 overflow-y-auto p-2 lg:absolute lg:inset-x-4 lg:top-[-0.5rem] lg:bottom-4 lg:m-0 lg:max-h-none">
            {items.map((item) => {
              const row = (
                <div className="grid h-6 grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3 text-sm">
                  <span className={cn("truncate", capitalize && "capitalize")}>
                    {capitalize ? item.name.replace(/_/g, " ") : item.name}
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
                      className="hover:bg-muted/50 focus-visible:ring-ring -mx-2 block rounded-md px-2 focus-visible:ring-2 focus-visible:outline-none"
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

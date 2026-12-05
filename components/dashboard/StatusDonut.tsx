"use client";

import Link from "next/link";
import { Cell, Pie, PieChart } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import type { CountByName } from "@/types/dashboard";

export interface DonutItem extends CountByName {
  /** Any CSS color, usually a theme variable (`var(--success)`), so the slice follows dark mode. */
  color: string;
  href: string;
}

/** A split by status as a donut (Recharts), with the total in the middle. The legend below it
 * prints every status's exact count and links into the matching filtered list, so the chart is
 * never the only way to read a number: statuses that share a color (lost/stolen) still differ by
 * name, and screen readers get the list while the SVG is hidden from them. */
export function StatusDonut({
  title,
  items,
  total,
  unit = "assets",
  emptyText = "No assets yet.",
}: {
  title: string;
  items: DonutItem[];
  total: number;
  /** What the number in the middle counts. */
  unit?: string;
  emptyText?: string;
}) {
  const slices = items.filter((i) => i.count > 0);
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {total === 0 ? (
          <p className="text-muted-foreground text-sm">{emptyText}</p>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="relative h-36 w-36 shrink-0" aria-hidden>
              <PieChart width={144} height={144} accessibilityLayer={false}>
                <Pie
                  data={slices}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={46}
                  outerRadius={70}
                  paddingAngle={slices.length > 1 ? 2 : 0}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {slices.map((s) => (
                    <Cell key={s.id} fill={s.color} />
                  ))}
                </Pie>
              </PieChart>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-semibold tabular-nums">
                  {total.toLocaleString("en-KE")}
                </span>
                <span className="text-muted-foreground text-xs">{unit}</span>
              </div>
            </div>
            <ul className="grid w-full min-w-0 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-1">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="hover:bg-muted/50 focus-visible:ring-ring -mx-2 flex items-center gap-2 rounded-md px-2 py-1 text-sm focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="min-w-0 flex-1 truncate capitalize">
                      {item.name.replace(/_/g, " ")}
                    </span>
                    <span className="tabular-nums">{item.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

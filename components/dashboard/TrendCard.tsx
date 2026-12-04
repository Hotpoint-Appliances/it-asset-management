"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

export interface TrendSeries<K extends string> {
  key: K;
  label: string;
  /** Any CSS color, usually a theme variable, so the line follows dark mode. */
  color: string;
  /** SVG dash pattern; the second series should have one so the lines differ by more than color. */
  dash?: string;
}

/** One calendar month ("YYYY-MM") with a count per series. */
export type TrendPoint<K extends string> = { month: string } & Record<
  K,
  number
>;

/** "2026-03" -> "Mar 26", built from the parts so no timezone can shift the month. */
function monthLabel(month: string, withYear = false): string {
  const [y, m] = month.split("-").map(Number);
  const name = new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-KE", {
    month: "short",
    timeZone: "UTC",
  });
  return withYear ? `${name} ${y}` : `${name} ${String(y).slice(2)}`;
}

/** Monthly counts as lines (Recharts), e.g. assets added vs disposed. The header totals and a
 * visually hidden table carry the same numbers, so the lines are never the only way to read
 * them; series also differ by dash, not just color. */
export function TrendCard<K extends string>({
  title,
  caption,
  series,
  data,
  className,
}: {
  title: string;
  /** The hidden table's caption, read out by screen readers. */
  caption: string;
  series: TrendSeries<K>[];
  data: TrendPoint<K>[];
  className?: string;
}) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-x-4 gap-y-2 pb-3">
        <div className="flex flex-col gap-1.5">
          <CardTitle className="text-base">{title}</CardTitle>
          <p className="text-muted-foreground text-xs">
            Last {data.length} months
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <svg width="18" height="8" aria-hidden>
                <line
                  x1="1"
                  y1="4"
                  x2="17"
                  y2="4"
                  stroke={s.color}
                  strokeWidth="2.5"
                  strokeDasharray={s.dash}
                  strokeLinecap="round"
                />
              </svg>
              {s.label}
              <span className="font-semibold tabular-nums">
                {data.reduce((sum, d) => sum + d[s.key], 0)}
              </span>
            </li>
          ))}
        </ul>
      </CardHeader>
      {/* On wide screens the chart grows to its row's height (e.g. beside the taller status
          donut), never below its own 14rem. */}
      <CardContent className="flex flex-1 flex-col pt-0">
        <div
          aria-hidden
          className="h-56 w-full lg:h-auto lg:min-h-56 lg:flex-1"
        >
          <LineChart
            responsive
            data={data}
            style={{ width: "100%", height: "100%" }}
            margin={{ top: 8, right: 8, bottom: 0, left: -24 }}
            accessibilityLayer={false}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="month"
              tickFormatter={(m: string) => monthLabel(m)}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              interval="preserveStartEnd"
              minTickGap={12}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              labelFormatter={(m) => monthLabel(String(m), true)}
              contentStyle={{
                background: "var(--card)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 12,
              }}
              labelStyle={{ color: "var(--foreground)", fontWeight: 600 }}
              cursor={{ stroke: "var(--border)" }}
            />
            {series.map((s) => (
              <Line
                key={s.key}
                type="linear"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2.5}
                strokeDasharray={s.dash}
                dot={{ r: 2.5, fill: s.color, strokeDasharray: "" }}
                activeDot={{ r: 4 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </div>
        <table className="sr-only">
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              {series.map((s) => (
                <th key={s.key} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.month}>
                <th scope="row">{monthLabel(d.month, true)}</th>
                {series.map((s) => (
                  <td key={s.key}>{d[s.key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

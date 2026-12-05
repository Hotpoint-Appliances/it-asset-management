import { TrendCard, type TrendSeries } from "./TrendCard";
import type { MonthlyMovement } from "@/types/dashboard";

const SERIES: TrendSeries<"added" | "disposed">[] = [
  { key: "added", label: "Added", color: "var(--primary)" },
  {
    key: "disposed",
    label: "Disposed",
    color: "var(--muted-foreground)",
    dash: "5 4",
  },
];

/** Assets added (registered, imports included) vs disposed per month. */
export function MovementTrendCard({ data }: { data: MonthlyMovement[] }) {
  return (
    <TrendCard
      title="Added vs disposed"
      caption="Assets added and disposed per month"
      series={SERIES}
      data={data}
      className="lg:col-span-2"
    />
  );
}

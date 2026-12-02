import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";

/** components/shared/RefreshButton: an icon button below `sm`, "Refresh" with its icon from `sm`. */
export function RefreshButtonSkeleton() {
  return <Skeleton className="h-10 w-12 sm:w-27" />;
}

/** Page title block. The title is static so it renders as real text; `description` does too when
 * it is static, otherwise a bar stands in for the data-driven subtitle (asset count, role).
 * The actions wrap below the title on a narrow screen, as the real headers' buttons do, rather
 * than running off the edge. `align="start"` is for the pages whose title row is `items-start` and
 * never wraps, with only a Refresh button beside the title (dashboard, notifications). */
export function PageHeaderSkeleton({
  title,
  description,
  descriptionWidth = "w-48",
  actions,
  align = "center",
}: {
  title: string;
  description?: string;
  /** Width of the bar for a data-driven subtitle: a short count ("24 assets") wants a short bar,
   * or the actions wrap below the title where the real ones don't. */
  descriptionWidth?: string;
  actions?: ReactNode;
  align?: "center" | "start";
}) {
  const heading = (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description ? (
        <p className="text-muted-foreground text-sm">{description}</p>
      ) : (
        <Skeleton className={cn("my-0.5 h-4", descriptionWidth)} />
      )}
    </div>
  );
  if (!actions) return heading;
  return (
    <div
      className={cn(
        "flex justify-between gap-2",
        align === "start" ? "items-start" : "flex-wrap items-center",
      )}
    >
      {heading}
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}

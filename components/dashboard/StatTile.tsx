import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

/** Single headline number (fleet summary). `href` makes the whole tile a link into the
 * pre-filtered assets list, so a count is always one click from the rows behind it. */
export function StatTile({
  label,
  value,
  icon: Icon,
  detail,
  href,
  tone = "default",
}: {
  label: string;
  /** A count, or preformatted text (e.g. "1.5 days", or "–" when there's nothing to measure). */
  value: number | string;
  /** A secondary count shown small after the number, e.g. "+ 37 disposed". */
  detail?: string;
  icon: PhosphorIcon;
  href?: string;
  tone?: "default" | "warning" | "danger";
}) {
  const body = (
    <Card
      className={cn("h-full transition-colors", href && "hover:bg-muted/50")}
    >
      {/* Two rows: label and icon on top, number (and any detail, bottom right) pinned to the
          bottom, so a row of tiles keeps its numbers level when some labels wrap to two lines. */}
      <CardContent className="flex h-full flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-muted-foreground min-w-0 text-xs font-medium tracking-wide break-words uppercase">
            {label}
          </p>
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
              tone === "default" && "bg-muted text-muted-foreground",
              tone === "warning" && "bg-warning/15 text-warning",
              tone === "danger" && "bg-destructive/15 text-destructive",
            )}
          >
            <Icon weight="bold" className="h-5 w-5" />
          </div>
        </div>
        {/* When a tile is too narrow for both, the detail wraps above the number (wrap-reverse),
            so the number stays on the bottom line, level with its neighbours'. */}
        <div className="mt-auto flex flex-wrap-reverse items-baseline justify-between gap-x-3">
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {typeof value === "number" ? value.toLocaleString("en-KE") : value}
          </p>
          {detail && (
            <p className="text-muted-foreground ml-auto text-xs tabular-nums">
              {detail}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
  return href ? (
    <Link
      href={href}
      className="focus-visible:ring-ring rounded-xl focus-visible:ring-2 focus-visible:outline-none"
    >
      {body}
    </Link>
  ) : (
    body
  );
}

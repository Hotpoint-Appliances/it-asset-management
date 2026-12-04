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
  value: number;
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
      {/* The number is pinned to the bottom of the tile, so a row of tiles keeps its numbers level
          when some labels wrap to two lines and others do not. */}
      <CardContent className="flex h-full items-center justify-between gap-3 p-5">
        <div className="flex min-w-0 flex-col self-stretch">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            {label}
          </p>
          {/* The detail sits under the label, not the number, so it never pushes this tile's
              number out of line with its neighbours'. */}
          {detail && (
            <p className="text-muted-foreground text-xs tabular-nums">
              {detail}
            </p>
          )}
          <p className="mt-auto pt-1 text-3xl font-semibold tracking-tight tabular-nums">
            {value.toLocaleString("en-KE")}
          </p>
        </div>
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

"use client";

import { cn } from "@/lib/utils";

/** A count that doubles as a toggle filter: the issue-form status chips and the audit log's
 * summary strip. `variant` adds a coloured dot (warning / success / danger / neutral). */
export function FilterChip({
  label,
  count,
  pressed,
  variant,
  onClick,
}: {
  label: string;
  count: number;
  pressed: boolean;
  variant?: string;
  onClick: () => void;
}) {
  const dot: Record<string, string> = {
    warning: "bg-warning",
    success: "bg-success",
    danger: "bg-destructive",
    neutral: "bg-muted-foreground",
  };
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "border-border hover:bg-muted focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none sm:min-h-9",
        pressed && "border-primary bg-primary/10 text-foreground font-medium",
      )}
    >
      {variant && dot[variant] && (
        <span
          aria-hidden="true"
          className={cn("h-2 w-2 rounded-full", dot[variant])}
        />
      )}
      {label}
      <span className="text-muted-foreground tabular-nums">{count}</span>
    </button>
  );
}

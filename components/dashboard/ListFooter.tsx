import Link from "next/link";

/** "View all 12" under a list that shows only its first few rows. */
export function ViewAll({ href, total }: { href: string; total: number }) {
  return (
    <Link
      href={href}
      className="text-primary focus-visible:ring-ring mt-2 self-start rounded-sm text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:outline-none"
    >
      View all {total.toLocaleString("en-KE")}
    </Link>
  );
}

/** "Showing 50 of 63" under a capped list that has no filtered page to link to. */
export function ShowingCount({
  shown,
  total,
}: {
  shown: number;
  total: number;
}) {
  return (
    <p className="text-muted-foreground mt-2 text-xs">
      Showing {shown.toLocaleString("en-KE")} of {total.toLocaleString("en-KE")}
    </p>
  );
}

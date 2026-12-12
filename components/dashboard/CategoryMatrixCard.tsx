import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

export interface MatrixCell {
  count: number;
  /** The assets list filtered to exactly the assets counted here. */
  href: string;
}

export interface MatrixColumn {
  key: string;
  label: string;
}

export interface MatrixRow {
  id: number;
  name: string;
  /** One per column, in column order. */
  cells: MatrixCell[];
  total: MatrixCell;
}

/** A category × value table of asset counts: one row per category, one column per value (a
 * status, a condition...), with totals on both edges. Every non-zero count links to the matching
 * assets; a 0 is shown, muted, and isn't a link. The table scrolls sideways inside the card on a
 * narrow screen, with the category column pinned. */
export function CategoryMatrixCard({
  title,
  caption,
  columns,
  rows,
  totals,
  grandTotal,
  className,
}: {
  title: string;
  caption?: string;
  columns: MatrixColumn[];
  rows: MatrixRow[];
  /** Column totals, in column order. */
  totals: MatrixCell[];
  grandTotal: MatrixCell;
  className?: string;
}) {
  return (
    <Card className={cn("flex min-w-0 flex-col", className)}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        {caption && <p className="text-muted-foreground text-xs">{caption}</p>}
      </CardHeader>
      <CardContent className="pt-0">
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">No assets match.</p>
        ) : (
          <div className="scroll-area-thin overflow-x-auto overscroll-x-contain pb-2">
            <table className="w-full text-sm tabular-nums">
              <caption className="sr-only">
                {title}: asset counts by category
              </caption>
              <thead>
                <tr className="border-border border-b">
                  <th
                    scope="col"
                    className="bg-card text-muted-foreground sticky left-0 z-10 py-2 pr-3 text-left text-xs font-medium"
                  >
                    Category
                  </th>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      className="text-muted-foreground min-w-16 px-2 py-2 text-right align-bottom text-xs font-medium first-letter:uppercase"
                    >
                      {c.label}
                    </th>
                  ))}
                  <th
                    scope="col"
                    className="text-muted-foreground min-w-14 py-2 pl-2 text-right align-bottom text-xs font-medium"
                  >
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-border/60 border-b">
                    <th
                      scope="row"
                      className="bg-card sticky left-0 z-10 max-w-48 truncate py-1.5 pr-3 text-left font-normal"
                      title={row.name}
                    >
                      {row.name}
                    </th>
                    {row.cells.map((cell, i) => (
                      <td
                        key={columns[i].key}
                        className="px-2 py-1.5 text-right"
                      >
                        <Count
                          cell={cell}
                          label={`${row.name}, ${columns[i].label}`}
                        />
                      </td>
                    ))}
                    <td className="py-1.5 pl-2 text-right font-medium">
                      <Count cell={row.total} label={`${row.name}, total`} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th
                    scope="row"
                    className="bg-card sticky left-0 z-10 py-2 pr-3 text-left font-medium"
                  >
                    Total
                  </th>
                  {totals.map((cell, i) => (
                    <td
                      key={columns[i].key}
                      className="px-2 py-2 text-right font-medium"
                    >
                      <Count cell={cell} label={`${columns[i].label}, total`} />
                    </td>
                  ))}
                  <td className="py-2 pl-2 text-right font-semibold">
                    <Count cell={grandTotal} label="All categories, total" />
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Count({ cell, label }: { cell: MatrixCell; label: string }) {
  if (cell.count === 0)
    return <span className="text-muted-foreground/60">0</span>;
  return (
    <Link
      href={cell.href}
      aria-label={`${cell.count} assets: ${label}`}
      className="hover:text-primary focus-visible:ring-ring -mx-1 rounded px-1 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:outline-none"
    >
      {cell.count}
    </Link>
  );
}

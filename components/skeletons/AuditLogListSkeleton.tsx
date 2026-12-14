import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import {
  PageHeaderSkeleton,
  RefreshButtonSkeleton,
} from "./PageHeaderSkeleton";
import { TableSkeleton } from "./TableSkeleton";

// Summary chips (All events, Failed sign-ins, Deletions, people), then the filters and two dates.
const CHIP_WIDTHS = ["w-32", "w-36", "w-28", "w-20"];
const FILTER_WIDTHS = ["w-24", "w-24", "w-36", "w-40", "w-40"];

/** Mirrors components/audit/AuditLogList.tsx: cards below `md`, the table from `md`. */
export function AuditLogListSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeaderSkeleton
        title="Audit log"
        descriptionWidth="w-20"
        actions={
          <>
            <RefreshButtonSkeleton />
            <Skeleton className="h-10 w-25" />
          </>
        }
      />
      <div className="flex flex-wrap gap-2">
        {CHIP_WIDTHS.map((width, i) => (
          <Skeleton key={i} className={cn("h-9 rounded-full", width)} />
        ))}
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <Skeleton className="h-10 flex-1" />
          <Skeleton className="h-10 w-20" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {FILTER_WIDTHS.map((width, i) => (
            <Skeleton key={i} className={cn("h-9", width)} />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2 md:hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
      <div className="hidden md:block">
        <TableSkeleton
          rows={10}
          columns={[
            { header: "When" },
            { header: "Event", cell: "badge" },
            { header: "Record", cell: "mono" },
            { header: "Change" },
            { header: "Performed by" },
            { header: "", cell: "actions", actions: 1 },
          ]}
        />
      </div>
    </div>
  );
}

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  PageHeaderSkeleton,
  RefreshButtonSkeleton,
} from "@/components/skeletons/PageHeaderSkeleton";
import { cn } from "@/lib/utils";

const TITLE_WIDTHS = ["w-3/4", "w-1/2", "w-2/3"];

/** Mirrors app/(dashboard)/notifications/page.tsx and NotificationsList: header with Refresh, the
 * All / Unread toggle with Mark all as read, and the list card's rows. */
export default function NotificationsLoading() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeaderSkeleton
        title="Notifications"
        description="Assignments, transfers, and warranty, maintenance and low-stock alerts."
        align="start"
        actions={<RefreshButtonSkeleton />}
      />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="bg-muted inline-flex rounded-lg p-1">
            <span className="bg-background rounded-md px-3 py-1.5 text-sm font-medium shadow-xs">
              All
            </span>
            <span className="text-muted-foreground px-3 py-1.5 text-sm font-medium">
              Unread
            </span>
          </div>
          <Skeleton className="h-9 w-39" />
        </div>
        <Card className="divide-border divide-y p-0">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex items-start gap-2 p-3 sm:p-4">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <Skeleton className="mt-0.5 h-8 w-8 shrink-0 rounded-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-0.5">
                  <div className="flex items-center justify-between gap-3">
                    <Skeleton className={cn("h-4", TITLE_WIDTHS[i % 3])} />
                    <Skeleton className="h-3 w-16 shrink-0" />
                  </div>
                  <Skeleton className="h-3 w-full max-w-md" />
                </div>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                <Skeleton className="h-4 w-4 rounded-sm" />
              </span>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

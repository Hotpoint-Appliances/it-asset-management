import { PageHeaderSkeleton } from "@/components/skeletons/PageHeaderSkeleton";
import { Skeleton } from "@/components/ui/Skeleton";

/** Mirrors app/(dashboard)/assets/[id]/accessories/edit/page.tsx: back link, header, the
 * asset's items, then the Add from stock row. */
export default function EditAssetAccessoriesLoading() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Skeleton className="my-3.5 h-4 w-36 sm:my-0.5" />
      <PageHeaderSkeleton title="Edit accessories" descriptionWidth="w-80" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-36" />
        <div className="border-border bg-muted/30 flex flex-col gap-4 rounded-xl border p-4 sm:p-5">
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-32" />
        <div className="border-border bg-muted/30 flex flex-col gap-4 rounded-xl border p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_1fr_auto]">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-20" />
          </div>
        </div>
      </div>
    </div>
  );
}

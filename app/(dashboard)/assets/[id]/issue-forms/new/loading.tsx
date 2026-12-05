import { PageHeaderSkeleton } from "@/components/skeletons/PageHeaderSkeleton";
import { Skeleton } from "@/components/ui/Skeleton";

/** Mirrors app/(dashboard)/assets/[id]/issue-forms/new/page.tsx: back link, header, the
 * summary box, then the fields. The HOD list can take a moment to load. */
export default function NewIssueFormLoading() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Skeleton className="my-3.5 h-4 w-36 sm:my-0.5" />
      <PageHeaderSkeleton
        title="Issue equipment form"
        descriptionWidth="w-80"
      />
      <Skeleton className="h-56 w-full rounded-lg" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-20 w-full" />
        </div>
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

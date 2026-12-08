import * as React from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import {
  PageHeaderSkeleton,
  RefreshButtonSkeleton,
} from "./PageHeaderSkeleton";
import { TableSkeleton } from "./TableSkeleton";

/** Mirrors components/accessories/AccessoriesList.tsx. */
export function AccessoriesListSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeaderSkeleton
        title="Accessories"
        descriptionWidth="w-28"
        actions={
          <>
            <RefreshButtonSkeleton />
            <Skeleton className="h-10 w-36" />
          </>
        }
      />
      <div className="flex flex-wrap gap-2">
        {["w-16", "w-28", "w-32"].map((width, i) => (
          <Skeleton key={i} className={cn("h-9 rounded-full", width)} />
        ))}
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          <Skeleton className="h-10 flex-1" />
          <Skeleton className="h-10 w-20" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {["w-20", "w-24", "w-28", "w-24"].map((width, i) => (
            <Skeleton key={i} className={cn("h-9", width)} />
          ))}
        </div>
      </div>
      <TableSkeleton
        rows={10}
        columns={[
          { header: "Tag", cell: "mono" },
          { header: "Type" },
          { header: "Status", cell: "badge" },
          { header: "Condition", cell: "badge" },
          { header: "Asset", cell: "mono" },
          { header: "Vendor" },
          { header: "Purchased" },
        ]}
      />
    </div>
  );
}

/** Mirrors components/accessories/AccessoryDetail.tsx. */
export function AccessoryDetailSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-3 p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col">
              <Skeleton className="my-0.5 h-3 w-20" />
              <Skeleton className="my-1 h-6 w-40" />
            </div>
            <div className="flex gap-2">
              <RefreshButtonSkeleton />
              <Skeleton className="h-10 w-20" />
            </div>
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
          <Skeleton className="h-4 w-64" />
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <Skeleton className="h-5 w-24" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3 pt-0">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex flex-col gap-1">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-32" />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <Skeleton className="h-5 w-20" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3 pt-0">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Mirrors app/(dashboard)/accessories/receive/page.tsx: header, Delivery and Purchase. */
export function ReceiveStockSkeleton() {
  const field = (width = "w-full") => (
    <div className="flex flex-col gap-1.5">
      <Skeleton className="h-4 w-24" />
      <Skeleton className={cn("h-10", width)} />
    </div>
  );
  return (
    <div className="flex flex-col gap-6">
      <PageHeaderSkeleton
        title="Receive stock"
        description="Each item gets its own tag and goes into storage, ready to add to an asset."
      />
      <div className="flex flex-col gap-6">
        <SectionSkeleton titleWidth="w-20">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
            {field()}
            {field()}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
            {field()}
          </div>
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-20 w-full" />
          </div>
        </SectionSkeleton>
        <SectionSkeleton titleWidth="w-20">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: 5 }, (_, i) => (
              <React.Fragment key={i}>{field()}</React.Fragment>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-16 w-full" />
          </div>
        </SectionSkeleton>
      </div>
    </div>
  );
}

/** A form section: its title, then its fields in the rounded card FormSection draws. */
function SectionSkeleton({
  titleWidth,
  children,
}: {
  titleWidth: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className={cn("h-4", titleWidth)} />
      <div className="border-border bg-muted/30 flex flex-col gap-4 rounded-xl border p-4 sm:p-5">
        {children}
      </div>
    </div>
  );
}

/** Mirrors app/(dashboard)/accessories/[id]/edit/page.tsx: header, Item and Purchase. */
export function AccessoryEditSkeleton() {
  const field = (
    <div className="flex flex-col gap-1.5">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col">
        <Skeleton className="my-0.5 h-3 w-20" />
        <Skeleton className="my-1 h-6 w-48" />
        <Skeleton className="mt-1 h-4 w-64" />
      </div>
      <SectionSkeleton titleWidth="w-12">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {field}
          {field}
          {field}
        </div>
      </SectionSkeleton>
      <SectionSkeleton titleWidth="w-20">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {Array.from({ length: 5 }, (_, i) => (
            <React.Fragment key={i}>{field}</React.Fragment>
          ))}
        </div>
        <Skeleton className="h-16 w-full" />
      </SectionSkeleton>
    </div>
  );
}

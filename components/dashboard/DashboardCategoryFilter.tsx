"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import {
  MultiSelectFilter,
  type MultiSelectOption,
} from "@/components/shared/MultiSelectFilter";

/** A Category filter for a dashboard tab, kept in the URL (`categoryId`, repeated) so the server
 * page reads it and the view can be linked to. */
export function DashboardCategoryFilter({
  options,
}: {
  options: MultiSelectOption[];
}) {
  const router = useRouteLoadingRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selected = searchParams
    .getAll("categoryId")
    .flatMap((v) => v.split(","))
    .filter(Boolean);

  function onChange(values: string[]) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("categoryId");
    values.forEach((v) => params.append("categoryId", v));
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <MultiSelectFilter
      label="Category"
      options={options}
      selected={selected}
      onChange={onChange}
    />
  );
}

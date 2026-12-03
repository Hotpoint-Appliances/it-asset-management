"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowsLeftRightIcon,
  DotsThreeIcon,
  EyeIcon,
  PencilSimpleIcon,
  TrashIcon,
} from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/Button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/DropdownMenu";
import { TransferDialog } from "./TransferDialog";
import { DisposalDialog } from "./DisposalDialog";
import { useRouteLoadingRouter } from "@/lib/hooks/useRouteLoadingRouter";
import type { AssetListItem } from "@/types/asset";
import type { Location } from "@/types/location";
import type { Department } from "@/types/department";
import type { AssetStatus } from "@/types/assetStatus";

/** Asset list row actions (phase-5-asset-lifecycle, per itam-design-system's "row-level actions
 * via DropdownMenu (View, Edit, Transfer, Dispose)" and phase-4's note that the list gains
 * Transfer/Dispose alongside its own View/Edit). Reuses the same TransferDialog/DisposalDialog
 * as the detail page, AssetListItem now carries the location/department/owner ids those need
 * (see types/asset.ts), so no second fetch is required to prefill Transfer. */
export function AssetRowActions({
  asset,
  canManage,
  locations,
  departments,
  statuses,
}: {
  asset: AssetListItem;
  canManage: boolean;
  locations: Location[];
  departments: Department[];
  statuses: AssetStatus[];
}) {
  const [transferOpen, setTransferOpen] = React.useState(false);
  const [disposeOpen, setDisposeOpen] = React.useState(false);
  const isDisposed = asset.statusName === "disposed";
  const router = useRouteLoadingRouter();

  /** Client-side navigations go through this component's router, which stays mounted until the
   * new page commits, unlike the menu items, which unmount when the menu closes on select.
   * Modified clicks (new tab) still fall through to the real anchor, since `onNavigate` only
   * fires for SPA navigations. */
  function navigateTo(href: string) {
    return (e: { preventDefault: () => void }) => {
      e.preventDefault();
      router.push(href);
    };
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon">
            <DotsThreeIcon weight="bold" className="h-4 w-4" />
            <span className="sr-only">
              Actions for {asset.name}, {asset.assetTag}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link
              href={`/assets/${asset.id}`}
              onNavigate={navigateTo(`/assets/${asset.id}`)}
            >
              <EyeIcon weight="bold" className="h-4 w-4" />
              View
            </Link>
          </DropdownMenuItem>
          {canManage && !isDisposed && (
            <DropdownMenuItem asChild>
              <Link
                href={`/assets/${asset.id}/edit`}
                onNavigate={navigateTo(`/assets/${asset.id}/edit`)}
              >
                <PencilSimpleIcon weight="bold" className="h-4 w-4" />
                Edit
              </Link>
            </DropdownMenuItem>
          )}
          {canManage && !isDisposed && (
            <DropdownMenuItem onSelect={() => setTransferOpen(true)}>
              <ArrowsLeftRightIcon weight="bold" className="h-4 w-4" />
              Transfer
            </DropdownMenuItem>
          )}
          {canManage && !isDisposed && (
            <DropdownMenuItem
              onSelect={() => setDisposeOpen(true)}
              className="text-destructive focus:text-destructive"
            >
              <TrashIcon weight="bold" className="h-4 w-4" />
              Dispose
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {canManage && (
        <TransferDialog
          asset={asset}
          locations={locations}
          departments={departments}
          statuses={statuses}
          open={transferOpen}
          onOpenChange={setTransferOpen}
        />
      )}
      {canManage && (
        <DisposalDialog
          assetId={asset.id}
          assetName={asset.name}
          open={disposeOpen}
          onOpenChange={setDisposeOpen}
        />
      )}
    </>
  );
}

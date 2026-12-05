import type { Metadata } from "next";
import { PlugIcon } from "@phosphor-icons/react/ssr";
import { requireRole } from "@/lib/auth/session";
import { listAccessoryTypes } from "@/lib/db/accessoryTypes";
import { listAccessoryFilterOptions } from "@/lib/db/accessories";
import { EmptyState } from "@/components/shared/EmptyState";
import { ReceiveStockForm } from "@/components/accessories/ReceiveStockForm";

export const metadata: Metadata = {
  title: "Receive stock",
  description:
    "Receive a delivery of accessories into stock, each with its own tag.",
};

export default async function ReceiveStockPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  await requireRole(["admin", "asset_manager"]);
  const { type } = await searchParams;
  const [types, options] = await Promise.all([
    listAccessoryTypes({ activeOnly: true }),
    listAccessoryFilterOptions(),
  ]);
  // ?type=3 (from the list filtered to one type) picks it, if it can be received.
  const requested = Number(Array.isArray(type) ? type[0] : type);
  const defaultTypeId = types.some((t) => t.id === requested)
    ? requested
    : null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Receive stock</h1>
        <p className="text-muted-foreground text-sm">
          Each item gets its own tag and goes into storage, ready to add to an
          asset.
        </p>
      </div>
      {types.length === 0 ? (
        <EmptyState
          icon={PlugIcon}
          title="No accessory types to receive"
          description="An admin adds accessory types, or reactivates retired ones, under Settings → Accessory types."
        />
      ) : (
        <ReceiveStockForm
          types={types}
          conditions={options.conditions}
          vendors={options.vendors}
          defaultTypeId={defaultTypeId}
        />
      )}
    </div>
  );
}

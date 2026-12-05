import { NextRequest, NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import { getAssetById } from "@/lib/db/assets";
import {
  listAssetAccessories,
  listAssetAccessoryItems,
  setAssetAccessoryItems,
  AssetAccessoryError,
} from "@/lib/db/assetAccessories";
import { validateAssetAccessoryItems } from "@/lib/validation/accessories";
import {
  scheduleAssetEventNotifications,
  scheduleLowStockCheck,
} from "@/lib/notifications/triggers";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;

  const { id } = await params;
  // getAssetById applies viewer department scoping, so it gates the accessory list too.
  const asset = await getAssetById(id, session);
  if (!asset) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }
  // accessories: by type ("Charger × 2"); items: each one, as the asset's tab lists them.
  const [accessories, items] = await Promise.all([
    listAssetAccessories(id),
    listAssetAccessoryItems(id),
  ]);
  return NextResponse.json({ accessories, items });
}

/** Sets exactly which items are on the asset (the /assets/[id]/accessories/edit page): body
 * `{ itemIds }`. New ones come from stock, left-out ones go back to it; see
 * setAssetAccessoryItems for the status lock and audit rows. */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin", "asset_manager"]);
  if (forbidden) return forbidden;

  const { id } = await params;
  const asset = await getAssetById(id, session);
  if (!asset) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const validated = validateAssetAccessoryItems(body?.itemIds);
  if (!validated.success) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const changes = await setAssetAccessoryItems(
      id,
      validated.data,
      session.userId,
    );
    if (!changes) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }
    // The accessory sync doesn't touch the asset's own fields, so the pre-save read stands in
    // for both sides of the change.
    scheduleLowStockCheck();
    scheduleAssetEventNotifications(
      { before: asset, after: asset, accessoryChanges: changes },
      session.userId,
    );
    return NextResponse.json({ changes: changes.length });
  } catch (err) {
    if (err instanceof AssetAccessoryError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}

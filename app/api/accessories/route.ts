import { NextRequest, NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import { AccessoryItemError, receiveAccessories } from "@/lib/db/accessories";
import { validateReceiveAccessories } from "@/lib/validation/accessories";
import { scheduleLowStockCheck } from "@/lib/notifications/triggers";

/** Receive stock: creates the items of one delivery. Admin and asset manager. */
export async function POST(request: NextRequest) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin", "asset_manager"]);
  if (forbidden) return forbidden;

  const body = await request.json().catch(() => null);
  const validated = validateReceiveAccessories(body);
  if (!validated.success) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const items = await receiveAccessories(validated.data, session.userId);
    scheduleLowStockCheck();
    return NextResponse.json({ items }, { status: 201 });
  } catch (err) {
    if (err instanceof AccessoryItemError) {
      return NextResponse.json(
        { error: err.message, serial: err.serial },
        { status: err.status },
      );
    }
    throw err;
  }
}

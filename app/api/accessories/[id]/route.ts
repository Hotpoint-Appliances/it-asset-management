import { NextRequest, NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import {
  AccessoryItemError,
  deleteAccessoryItem,
  updateAccessoryItem,
} from "@/lib/db/accessories";
import { validateAccessoryItemUpdate } from "@/lib/validation/accessories";
import { scheduleLowStockCheck } from "@/lib/notifications/triggers";

const UUID = /^[0-9a-f-]{36}$/i;

function notFound() {
  return NextResponse.json({ error: "Accessory not found" }, { status: 404 });
}

function errorResponse(err: unknown) {
  if (err instanceof AccessoryItemError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  throw err;
}

/** Edit an item: serial, status (while unattached), condition, vendor and purchase details. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin", "asset_manager"]);
  if (forbidden) return forbidden;

  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  const body = await request.json().catch(() => null);
  const validated = validateAccessoryItemUpdate(body);
  if (!validated.success) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const accessory = await updateAccessoryItem(
      id,
      validated.data,
      session.userId,
    );
    scheduleLowStockCheck();
    return NextResponse.json({ accessory });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Soft delete, for an item entered by mistake (admin only, like deleting an asset). */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin"]);
  if (forbidden) return forbidden;

  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  try {
    await deleteAccessoryItem(id, session.userId);
    scheduleLowStockCheck();
    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err);
  }
}

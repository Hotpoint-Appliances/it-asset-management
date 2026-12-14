import { NextRequest, NextResponse } from "next/server";
import { auditDelete, auditUpdate } from "@/lib/db/systemAuditLog";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import {
  updateAccessoryType,
  deleteAccessoryType,
  AccessoryTypeInUseError,
} from "@/lib/db/accessoryTypes";
import { validateAccessoryTypeInput } from "@/lib/validation/accessories";
import { isUniqueViolation } from "@/lib/db/query";
import { scheduleLowStockCheck } from "@/lib/notifications/triggers";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin"]);
  if (forbidden) return forbidden;

  const id = Number((await params).id);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const validated = validateAccessoryTypeInput(body);
  if (!validated.success) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const accessoryType = await auditUpdate(
      "accessory_type",
      id,
      session.userId,
      () => updateAccessoryType(id, validated.data),
    );
    if (!accessoryType) {
      return NextResponse.json(
        { error: "Accessory type not found" },
        { status: 404 },
      );
    }
    scheduleLowStockCheck();
    return NextResponse.json({ accessoryType });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return NextResponse.json(
        { error: "An accessory type with this name already exists" },
        { status: 409 },
      );
    }
    throw err;
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin"]);
  if (forbidden) return forbidden;

  const id = Number((await params).id);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  try {
    const deleted = await auditDelete(
      "accessory_type",
      id,
      session.userId,
      () => deleteAccessoryType(id),
    );
    if (!deleted) {
      return NextResponse.json(
        { error: "Accessory type not found" },
        { status: 404 },
      );
    }
  } catch (err) {
    if (err instanceof AccessoryTypeInUseError) {
      return NextResponse.json(
        {
          error:
            "Cannot delete: accessories of this type are on record. Retire it instead.",
        },
        { status: 409 },
      );
    }
    throw err;
  }

  return NextResponse.json({ success: true });
}

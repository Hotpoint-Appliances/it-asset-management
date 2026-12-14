import { NextRequest, NextResponse } from "next/server";
import { auditCreate } from "@/lib/db/systemAuditLog";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import {
  listAccessoryTypes,
  createAccessoryType,
} from "@/lib/db/accessoryTypes";
import { validateAccessoryTypeInput } from "@/lib/validation/accessories";
import { isUniqueViolation } from "@/lib/db/query";
import { scheduleLowStockCheck } from "@/lib/notifications/triggers";

/** ?active=1 returns only the entries pickers may offer. */
export async function GET(request: NextRequest) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;

  const activeOnly = request.nextUrl.searchParams.get("active") === "1";
  const accessoryTypes = await listAccessoryTypes({ activeOnly });
  return NextResponse.json({ accessoryTypes });
}

export async function POST(request: NextRequest) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin"]);
  if (forbidden) return forbidden;

  const body = await request.json().catch(() => null);
  const validated = validateAccessoryTypeInput(body);
  if (!validated.success) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const accessoryType = await createAccessoryType(validated.data);
    await auditCreate("accessory_type", accessoryType.id, session.userId);
    scheduleLowStockCheck();
    return NextResponse.json({ accessoryType }, { status: 201 });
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

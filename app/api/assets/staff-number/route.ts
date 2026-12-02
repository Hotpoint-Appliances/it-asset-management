import { NextRequest, NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import { findStaffNumber } from "@/lib/db/assets";

/** GET ?userId=… or ?email=…: the staff number last recorded for that person, so the Transfer
 * dialog can prefill it for a new owner. */
export async function GET(request: NextRequest) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin", "asset_manager"]);
  if (forbidden) return forbidden;

  const params = request.nextUrl.searchParams;
  const userId = params.get("userId")?.trim() || null;
  const email = params.get("email")?.trim() || null;
  if (userId && !/^[0-9a-f-]{36}$/i.test(userId)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }
  return NextResponse.json({
    staffNumber: await findStaffNumber({ userId, email }),
  });
}

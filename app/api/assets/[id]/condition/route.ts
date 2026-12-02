import { NextRequest, NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import { getAssetById, changeAssetCondition } from "@/lib/db/assets";
import { isForeignKeyViolation } from "@/lib/db/query";
import { requireNumber } from "@/lib/validation/helpers";
import { scheduleAssetEventNotifications } from "@/lib/notifications/triggers";
import { listAssetStatuses } from "@/lib/db/assetStatuses";
import { statusAlongsideError } from "@/lib/assets/actionStatus";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin", "asset_manager"]);
  if (forbidden) return forbidden;

  const { id } = await params;
  const existing = await getAssetById(id, session);
  if (!existing) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }
  if (existing.statusName === "disposed") {
    return NextResponse.json(
      { error: "A disposed asset's condition cannot be changed" },
      { status: 400 },
    );
  }

  const body = await request.json().catch(() => null);
  const conditionId = requireNumber(
    (body as Record<string, unknown> | null)?.conditionId,
  );
  if (conditionId === undefined) {
    return NextResponse.json(
      { error: "conditionId is required" },
      { status: 400 },
    );
  }

  // Optional status change in the same step; unchanged means none.
  const rawStatusId = (body as Record<string, unknown> | null)?.statusId;
  let statusId: number | undefined;
  if (rawStatusId !== undefined && rawStatusId !== null) {
    statusId = requireNumber(rawStatusId);
    if (statusId === undefined) {
      return NextResponse.json(
        { error: "statusId must be a number" },
        { status: 400 },
      );
    }
    if (statusId === existing.statusId) {
      statusId = undefined;
    } else {
      const status = (await listAssetStatuses()).find((s) => s.id === statusId);
      const error = status
        ? statusAlongsideError(status.name)
        : "That status does not exist";
      if (error) return NextResponse.json({ error }, { status: 400 });
    }
  }

  let change;
  try {
    change = await changeAssetCondition(
      id,
      conditionId,
      session.userId,
      statusId,
    );
  } catch (err) {
    if (isForeignKeyViolation(err)) {
      return NextResponse.json(
        { error: "That condition or status does not exist" },
        { status: 400 },
      );
    }
    throw err;
  }
  if (!change) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }
  scheduleAssetEventNotifications(change, session.userId);
  return NextResponse.json({ asset: change.after });
}

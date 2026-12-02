import { NextRequest, NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import { getAssetById, transferAsset } from "@/lib/db/assets";
import { validateTransferInput } from "@/lib/validation/assetLifecycle";
import { isForeignKeyViolation } from "@/lib/db/query";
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
      { error: "A disposed asset cannot be transferred" },
      { status: 400 },
    );
  }

  const body = await request.json().catch(() => null);
  const validated = validateTransferInput(body);
  if (!validated.success) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  // A status picked alongside the transfer: unchanged means none.
  if (validated.data.statusId === existing.statusId) {
    delete validated.data.statusId;
  }
  if (validated.data.statusId !== undefined) {
    const status = (await listAssetStatuses()).find(
      (s) => s.id === validated.data.statusId,
    );
    const error = status
      ? statusAlongsideError(status.name)
      : "That status does not exist";
    if (error) return NextResponse.json({ error }, { status: 400 });
  }

  let change;
  try {
    change = await transferAsset(id, validated.data, session.userId);
  } catch (err) {
    if (isForeignKeyViolation(err)) {
      return NextResponse.json(
        {
          error:
            "One of the referenced location/department/user records does not exist",
        },
        { status: 400 },
      );
    }
    throw err;
  }
  if (!change) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }
  // After the commit, never inside it: a notification/email failure must not undo the transfer.
  scheduleAssetEventNotifications(change, session.userId);
  return NextResponse.json({ asset: change.after });
}

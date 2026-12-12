import { NextRequest, NextResponse } from "next/server";
import { auditDelete, auditUpdate } from "@/lib/db/systemAuditLog";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import {
  updateSpecificationOption,
  deleteSpecificationOption,
} from "@/lib/db/specificationOptions";
import { validateSpecificationOptionInput } from "@/lib/validation/specificationOptions";
import { ReferencedByAssetsError } from "@/lib/db/refCheck";
import { isUniqueViolation } from "@/lib/db/query";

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
  const validated = validateSpecificationOptionInput(body);
  if (!validated.success) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const option = await auditUpdate(
      "specification_option",
      id,
      session.userId,
      () => updateSpecificationOption(id, validated.data),
    );
    if (!option) {
      return NextResponse.json({ error: "Option not found" }, { status: 404 });
    }
    return NextResponse.json({ option });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return NextResponse.json(
        { error: "This list already has an option with that name" },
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
      "specification_option",
      id,
      session.userId,
      () => deleteSpecificationOption(id),
    );
    if (!deleted) {
      return NextResponse.json({ error: "Option not found" }, { status: 404 });
    }
  } catch (err) {
    if (err instanceof ReferencedByAssetsError) {
      return NextResponse.json(
        { error: "Cannot delete: still used by one or more assets." },
        { status: 409 },
      );
    }
    throw err;
  }

  return NextResponse.json({ success: true });
}

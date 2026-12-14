import { NextRequest, NextResponse } from "next/server";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import { updateUser, setUserActive } from "@/lib/db/users";
import { isUniqueViolation } from "@/lib/db/query";
import { setSessionCookie } from "@/lib/auth/session";
import { validateUpdateUserInput } from "@/lib/validation/users";
import { auditUpdate } from "@/lib/db/systemAuditLog";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin"]);
  if (forbidden) return forbidden;

  const { id } = await params;
  const body = await request.json().catch(() => null);

  // Deactivate/reactivate: { isActive: boolean } with no other fields.
  if (
    body &&
    typeof body === "object" &&
    "isActive" in body &&
    Object.keys(body).length === 1
  ) {
    if (typeof body.isActive !== "boolean") {
      return NextResponse.json(
        { error: "isActive must be a boolean" },
        { status: 400 },
      );
    }
    const user = await auditUpdate("user", id, session.userId, () =>
      setUserActive(id, body.isActive),
    );
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    return NextResponse.json({ user });
  }

  const validated = validateUpdateUserInput(body);
  if (!validated.success) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  // A reset signs the user out everywhere, like a self-service change (app/api/auth/password).
  // Whole seconds, matching the JWT `iat` it's compared against.
  const passwordChangedAt = validated.data.password
    ? new Date(Math.floor(Date.now() / 1000) * 1000)
    : null;

  try {
    // A new password is never recorded, only that an admin set one.
    const user = await auditUpdate(
      "user",
      id,
      session.userId,
      () => updateUser(id, validated.data, passwordChangedAt),
      passwordChangedAt ? { actionType: "password_set" } : undefined,
    );
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    // An admin resetting their own password keeps this session; the DB supplies the current
    // role/name on every request, so the old payload is fine to re-sign.
    if (passwordChangedAt && id === session.userId) {
      await setSessionCookie({
        userId: session.userId,
        roleId: session.roleId,
        roleName: session.roleName,
        departmentId: session.departmentId,
        fullName: session.fullName,
        email: session.email,
      });
    }
    return NextResponse.json({ user });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return NextResponse.json(
        { error: "A user with that email already exists" },
        { status: 409 },
      );
    }
    throw err;
  }
}

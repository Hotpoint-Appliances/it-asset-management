import { NextRequest, NextResponse } from "next/server";
import { findUserByEmail, touchLastLogin } from "@/lib/db/users";
import { verifyPassword } from "@/lib/auth/password";
import { setSessionCookie } from "@/lib/auth/session";
import { validateLoginInput } from "@/lib/validation/auth";
import { logSystemEvent } from "@/lib/db/systemAuditLog";
import { requestIp } from "@/lib/requestIp";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const validated = validateLoginInput(body);
  if (!validated.success) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const { email, password } = validated.data;
  const user = await findUserByEmail(email);
  const ip = requestIp(request);
  const failed = (note: string) =>
    logSystemEvent({
      entityType: "auth",
      entityId: user?.id ?? null,
      entityLabel: user?.email ?? email,
      actionType: "sign_in_failed",
      note,
      ip,
      performedBy: user?.id ?? null,
    });

  if (!user || !user.isActive) {
    await failed(
      user ? "Account is deactivated" : "No account with this email",
    );
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 },
    );
  }

  const passwordValid = await verifyPassword(password, user.passwordHash);
  if (!passwordValid) {
    await failed("Wrong password");
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 },
    );
  }

  await setSessionCookie({
    userId: user.id,
    roleId: user.roleId,
    roleName: user.roleName,
    departmentId: user.departmentId,
    fullName: user.fullName,
    email: user.email,
  });
  await touchLastLogin(user.id);
  await logSystemEvent({
    entityType: "auth",
    entityId: user.id,
    entityLabel: user.email,
    actionType: "sign_in",
    note: "Email and password",
    ip,
    performedBy: user.id,
  });

  return NextResponse.json({
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      roleName: user.roleName,
      departmentId: user.departmentId,
    },
  });
}

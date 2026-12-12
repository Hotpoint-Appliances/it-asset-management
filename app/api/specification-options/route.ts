import { NextRequest, NextResponse } from "next/server";
import { auditCreate } from "@/lib/db/systemAuditLog";
import { getApiSession, requireApiRole } from "@/lib/auth/api";
import {
  listSpecificationOptions,
  createSpecificationOption,
} from "@/lib/db/specificationOptions";
import { validateSpecificationOptionInput } from "@/lib/validation/specificationOptions";
import { isUniqueViolation } from "@/lib/db/query";

export async function GET() {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;

  const options = await listSpecificationOptions();
  return NextResponse.json({ options });
}

export async function POST(request: NextRequest) {
  const session = await getApiSession();
  if (session instanceof NextResponse) return session;
  const forbidden = requireApiRole(session, ["admin"]);
  if (forbidden) return forbidden;

  const body = await request.json().catch(() => null);
  const validated = validateSpecificationOptionInput(body);
  if (!validated.success) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  try {
    const option = await createSpecificationOption(validated.data);
    await auditCreate("specification_option", option.id, session.userId);
    return NextResponse.json({ option }, { status: 201 });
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

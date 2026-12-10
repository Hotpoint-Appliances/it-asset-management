import { NextRequest, NextResponse } from "next/server";
import { findUserByEmail, touchLastLogin } from "@/lib/db/users";
import {
  clearSessionCookie,
  getSession,
  setSessionCookie,
} from "@/lib/auth/session";
import { verifySsoHandoff } from "@/lib/auth/sso";
import { withBasePath } from "@/lib/basePath";

/** A relative redirect: it lands on whatever origin the browser used (nginx in production, the
 * Hub's dev rewrite locally), where an absolute URL built from this request's Host could point
 * the iframe at the upstream port instead. No caching, so a redirect is never replayed. */
function redirectTo(path: string): NextResponse {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: withBasePath(path), "Cache-Control": "no-store" },
  });
}

/** Signs in from the Apps Hub's iframe (see lib/auth/sso.ts). Only an existing, active account
 * is signed in, with its own role here; the Hub's `itam` role only decides who is sent. */
export async function GET(request: NextRequest) {
  const check = verifySsoHandoff(request.nextUrl.searchParams);
  if (!check.ok) {
    return redirectTo(
      `/sso-unavailable?reason=${check.reason === "expired" ? "expired" : "invalid"}`,
    );
  }

  try {
    // A session for someone else (a shared PC, or another account on the Hub) must never be
    // reused: drop it first, so a refused sign-in below can't leave them signed in here.
    const existing = await getSession();
    if (existing && existing.email.toLowerCase() !== check.email) {
      await clearSessionCookie();
    }

    const user = await findUserByEmail(check.email);
    if (!user || !user.isActive) {
      return redirectTo("/sso-unavailable?reason=no_account");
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
    return redirectTo("/");
  } catch (error) {
    console.error("SSO sign-in failed:", error);
    return redirectTo("/sso-unavailable?reason=invalid");
  }
}

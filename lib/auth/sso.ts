import crypto from "crypto";

/** The Apps Hub's SSO hand-off (app/api/auth/sso): the Hub embeds this app in an iframe for
 * holders of its `itam` role and signs `JSON.stringify([email, name, timestamp])` with the
 * secret both apps share (SSO_SHARED_SECRET). Keep the format in step with the Hub's
 * app/api/embed/[app]/route.ts; changing it means deploying both together. */

/** How old a hand-off may be. The Hub signs it when the iframe requests it, so a real one is
 * seconds old; anything older is a replay or a stale prefetch. */
const MAX_AGE_MS = 2 * 60 * 1000;
/** The timestamp comes from the Hub's clock: allow it to run a little ahead of ours. */
const MAX_FUTURE_SKEW_MS = 30 * 1000;

export type SsoCheck =
  | { ok: true; email: string }
  | { ok: false; reason: "invalid" | "expired" | "not_configured" };

export function verifySsoHandoff(params: URLSearchParams): SsoCheck {
  const email = params.get("email");
  const name = params.get("name") ?? "";
  const timestamp = params.get("timestamp");
  const signature = params.get("signature");
  if (!email || !timestamp || !signature)
    return { ok: false, reason: "invalid" };

  // Epoch milliseconds only: anything else parses to NaN, and NaN comparisons are always false,
  // which would skip the age check
  if (!/^\d{13}$/.test(timestamp)) return { ok: false, reason: "invalid" };

  const secret = process.env.SSO_SHARED_SECRET?.trim();
  if (!secret) {
    console.error("SSO_SHARED_SECRET is not set - refusing SSO sign-in");
    return { ok: false, reason: "not_configured" };
  }

  // Signature before age, so an expired notice is only ever shown for a genuine hand-off
  const expected = crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify([email, name, timestamp]))
    .digest();
  const given = /^[0-9a-f]{64}$/i.test(signature)
    ? Buffer.from(signature, "hex")
    : null;
  if (!given || !crypto.timingSafeEqual(given, expected)) {
    return { ok: false, reason: "invalid" };
  }

  const age = Date.now() - Number(timestamp);
  if (age > MAX_AGE_MS || age < -MAX_FUTURE_SKEW_MS) {
    console.warn("SSO hand-off outside its time window", { age });
    return { ok: false, reason: "expired" };
  }

  return { ok: true, email: email.trim().toLowerCase() };
}

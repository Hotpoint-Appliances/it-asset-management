/** The caller's IP: nginx sets X-Real-IP (deploy/nginx-itam.conf); X-Forwarded-For covers any
 * other proxy in front. Capped at the 64 characters the audit columns hold. */
export function requestIp(request: Request): string | null {
  const ip =
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    null;
  return ip ? ip.slice(0, 64) : null;
}

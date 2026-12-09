/**
 * Validates post-login callbackUrl values to prevent open-redirect vulnerabilities.
 * Only permits same-origin relative paths starting with a single '/'.
 */
export function sanitizeCallbackUrl(raw, fallback = "/dashboard") {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  return trimmed;
}

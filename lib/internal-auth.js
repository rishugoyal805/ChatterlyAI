/**
 * Shared server-side helpers for authenticating internal requests to
 * ChatterlyAI's FastAPI and Socket.IO backend services.
 */

export function trimTrailingSlashes(url) {
  return typeof url === "string" ? url.trim().replace(/\/+$/, "") : "";
}

/**
 * Resolves the FastAPI Agentic backend base URL.
 */
export function getAgenticBackendUrl() {
  return trimTrailingSlashes(
    process.env.AGENTIC_BACKEND_URL ||
      process.env.NEXT_PUBLIC_AGENTIC_BACKEND_URL ||
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      ""
  );
}

/**
 * Strips any Socket.IO namespace path (e.g. /ai, /chat) when forming
 * server-side HTTP emit URLs against the Socket.IO server origin.
 */
export function extractSocketHttpOrigin(rawUrl) {
  const cleaned = trimTrailingSlashes(rawUrl);
  if (!cleaned) return "";
  try {
    const parsed = new URL(cleaned);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return cleaned.replace(/\/(ai|chat)$/i, "");
  }
}

export function getAiSocketHttpBase() {
  return (
    extractSocketHttpOrigin(
      process.env.SOCKET_BACKEND_URL ||
        process.env.NEXT_PUBLIC_SOCKET_BACKEND_URL ||
        process.env.NEXT_PUBLIC_AI_SOCKET_BACKEND_URL
    ) || "https://chatterly-backend-2-es62.onrender.com"
  );
}

export function getChatSocketHttpBase() {
  return (
    extractSocketHttpOrigin(
      process.env.SOCKET_BACKEND_URL ||
        process.env.NEXT_PUBLIC_SOCKET_BACKEND_URL ||
        process.env.NEXT_PUBLIC_CHAT_SOCKET_BACKEND_URL
    ) || ""
  );
}

/**
 * Returns the shared internal secret header if configured, allowing external
 * backend services to reject unauthenticated public callers.
 */
export function getInternalSecretHeaders() {
  const secret = process.env.INTERNAL_API_SECRET?.trim();
  return secret ? { "X-Internal-Secret": secret } : {};
}

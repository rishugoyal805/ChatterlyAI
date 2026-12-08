/**
 * Resolves the Socket.IO endpoint for either the AI room namespace (`/ai`) or
 * friend/group chat namespace (`/chat`).
 *
 * Supports both:
 * 1) A single unified Socket.IO server via `NEXT_PUBLIC_SOCKET_BACKEND_URL`
 *    (automatically appends `/ai` and `/chat` namespaces).
 * 2) Separate legacy Socket.IO servers via `NEXT_PUBLIC_AI_SOCKET_BACKEND_URL`
 *    and `NEXT_PUBLIC_CHAT_SOCKET_BACKEND_URL`.
 */
export function resolveSocketUrl(kind) {
  const unifiedBase = (process.env.NEXT_PUBLIC_SOCKET_BACKEND_URL || "")
    .trim()
    .replace(/\/+$/, "");

  if (unifiedBase) {
    const ns = kind === "chat" ? "chat" : "ai";
    return unifiedBase.endsWith(`/${ns}`) ? unifiedBase : `${unifiedBase}/${ns}`;
  }

  if (kind === "chat") {
    return (process.env.NEXT_PUBLIC_CHAT_SOCKET_BACKEND_URL || "").trim();
  }

  return (process.env.NEXT_PUBLIC_AI_SOCKET_BACKEND_URL || "").trim();
}

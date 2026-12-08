import { io } from "socket.io-client";
import { resolveSocketUrl } from "@/lib/socket-config";

/**
 * Opens a Socket.IO client configured with WebSocket + polling fallback and
 * short-lived JWT handshake auth retrieved fresh on connect & reconnect.
 */
export function createAuthenticatedSocket(kind) {
  const url = resolveSocketUrl(kind);
  return io(url || undefined, {
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
    auth: async (cb) => {
      try {
        const res = await fetch("/api/socket-token", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data?.token) {
            cb({ token: data.token });
            return;
          }
        }
      } catch {
        // Fallback cleanly if token endpoint is unreachable or unconfigured
      }
      cb({});
    },
  });
}

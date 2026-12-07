import { redis } from "./redis.js";

const memoryTyping = new Map();

/**
 * Sets or clears typing status for a user in a chatbox with a short TTL.
 */
export async function setTypingStatus(chatboxId, userEmail, isTyping, ttlSeconds = 5) {
  const key = `typing:${chatboxId}`;

  if (redis) {
    try {
      const raw = await redis.get(key);
      const current = raw && typeof raw === "object" ? { ...raw } : {};
      if (isTyping) {
        current[userEmail] = Date.now() + ttlSeconds * 1000;
      } else {
        delete current[userEmail];
      }
      await redis.set(key, JSON.stringify(current), { ex: ttlSeconds + 2 });
      return;
    } catch {
      // Fall back to memory store
    }
  }

  const current = memoryTyping.get(key) || {};
  if (isTyping) {
    current[userEmail] = Date.now() + ttlSeconds * 1000;
  } else {
    delete current[userEmail];
  }
  memoryTyping.set(key, current);
}

/**
 * Returns active typing user emails for a chatbox, excluding the caller.
 */
export async function getTypingUsers(chatboxId, excludeEmail) {
  const key = `typing:${chatboxId}`;
  const now = Date.now();
  let map = {};

  if (redis) {
    try {
      const raw = await redis.get(key);
      if (typeof raw === "string") {
        map = JSON.parse(raw);
      } else if (raw && typeof raw === "object") {
        map = raw;
      }
    } catch {
      map = memoryTyping.get(key) || {};
    }
  } else {
    map = memoryTyping.get(key) || {};
  }

  return Object.entries(map)
    .filter(
      ([email, expiresAt]) =>
        email !== excludeEmail && typeof expiresAt === "number" && expiresAt > now
    )
    .map(([email]) => email);
}

import { redis } from "./redis.js";

/**
 * Extracts best-effort client IP from request headers for rate-limit keys.
 */
export function getClientIp(req) {
  const forwarded = req?.headers?.get?.("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req?.headers?.get?.("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}

/**
 * Fixed-window rate limiter backed by Upstash Redis.
 * Fails open if Redis is unconfigured or unreachable so user functionality is never blocked.
 */
export async function checkRateLimit(
  key,
  limit = 20,
  windowSeconds = 60,
  client = null
) {
  const activeClient = client || (
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
      ? redis
      : null
  );

  if (!activeClient) {
    return { allowed: true, remaining: limit };
  }

  try {
    const count = await activeClient.incr(key);
    if (count === 1) {
      await activeClient.expire(key, windowSeconds);
    }
    const allowed = count <= limit;
    return {
      allowed,
      remaining: Math.max(0, limit - count),
    };
  } catch (err) {
    console.warn("Rate limit check skipped (Redis error):", err?.message || err);
    return { allowed: true, remaining: limit };
  }
}

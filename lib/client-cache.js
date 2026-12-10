/**
 * Unified user-scoped client cache combining:
 * - L1 in-memory Map + in-flight request deduplication
 * - L2 localStorage (cross-tab / persistent user lists & profile)
 * - L2 sessionStorage (tab-scoped conversations, messages & notifications)
 * - Lightweight non-sensitive cookie hints (UI preferences / last view)
 *
 * Zero server cost, automatic quota-safe LRU eviction, and instant
 * Stale-While-Revalidate (SWR) hydration across pages.
 */

const CACHE_PREFIX = "chatterly_cache_v1";
const ACTIVE_USER_KEY = "chatterly_active_user_v1";
const UI_HINT_COOKIE = "chatterly_ui_hints";
const MAX_PERSIST_BYTES = 260_000;

export const CACHE_POLICIES = {
  user_session: { storage: "session", ttlMs: 5 * 60_000, maxStaleMs: 15 * 60_000 },
  profile: { storage: "local", ttlMs: 10 * 60_000, maxStaleMs: 60 * 60_000 },
  ai_chats: { storage: "local", ttlMs: 3 * 60_000, maxStaleMs: 30 * 60_000 },
  friends: { storage: "local", ttlMs: 90_000, maxStaleMs: 20 * 60_000 },
  bookmarks: { storage: "local", ttlMs: 5 * 60_000, maxStaleMs: 30 * 60_000 },
  ai_modes: { storage: "local", ttlMs: 10 * 60_000, maxStaleMs: 60 * 60_000 },
  analytics: { storage: "local", ttlMs: 5 * 60_000, maxStaleMs: 30 * 60_000 },
  study_deck: { storage: "local", ttlMs: 3 * 60_000, maxStaleMs: 20 * 60_000 },
  interview_scores: { storage: "local", ttlMs: 5 * 60_000, maxStaleMs: 30 * 60_000 },
  blocked_users: { storage: "local", ttlMs: 5 * 60_000, maxStaleMs: 30 * 60_000 },
  study_docs: { storage: "session", ttlMs: 3 * 60_000, maxStaleMs: 15 * 60_000 },
  notifications: { storage: "session", ttlMs: 45_000, maxStaleMs: 5 * 60_000 },
  friend_requests: { storage: "session", ttlMs: 45_000, maxStaleMs: 5 * 60_000 },
  sessions: { storage: "session", ttlMs: 2 * 60_000, maxStaleMs: 10 * 60_000 },
  "conversation:": {
    storage: "session",
    ttlMs: 2 * 60_000,
    maxStaleMs: 15 * 60_000,
    maxEntries: 6,
  },
  "chatbox:": {
    storage: "session",
    ttlMs: 60_000,
    maxStaleMs: 10 * 60_000,
    maxEntries: 6,
  },
};

const DEFAULT_POLICY = {
  storage: "session",
  ttlMs: 60_000,
  maxStaleMs: 5 * 60_000,
};

const memoryCache = new Map();
const inFlightRequests = new Map();

function getStorageByKind(kind, overrides = null) {
  if (overrides && overrides[kind]) return overrides[kind];
  try {
    if (kind === "local" && typeof globalThis.localStorage !== "undefined") {
      return globalThis.localStorage;
    }
    if (kind === "session" && typeof globalThis.sessionStorage !== "undefined") {
      return globalThis.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function normalizeCacheOwner(owner = "") {
  return String(owner || "").trim().toLowerCase();
}

export function setActiveCacheUser(email, storageOverrides = null) {
  const normalized = normalizeCacheOwner(email);
  if (!normalized) return;
  const local = getStorageByKind("local", storageOverrides);
  try {
    const previous = local?.getItem(ACTIVE_USER_KEY) || "";
    if (previous && previous !== normalized) {
      memoryCache.clear();
      inFlightRequests.clear();
    }
    local?.setItem(ACTIVE_USER_KEY, normalized);
  } catch {
    // ignore storage errors
  }
}

export function getActiveCacheUser(storageOverrides = null) {
  const local = getStorageByKind("local", storageOverrides);
  try {
    const stored = local?.getItem(ACTIVE_USER_KEY);
    if (stored) return normalizeCacheOwner(stored);
    const legacyEmail = local?.getItem("email");
    if (legacyEmail) return normalizeCacheOwner(legacyEmail);
  } catch {
    // ignore
  }
  return "anon";
}

export function getCachePolicy(cacheKey = "") {
  const key = String(cacheKey || "");
  if (CACHE_POLICIES[key]) return CACHE_POLICIES[key];
  for (const [pattern, policy] of Object.entries(CACHE_POLICIES)) {
    if (pattern.endsWith(":") && key.startsWith(pattern)) {
      return policy;
    }
  }
  return DEFAULT_POLICY;
}

export function buildFullCacheKey(cacheKey, owner = "", storageOverrides = null) {
  const resolvedOwner = normalizeCacheOwner(owner) || getActiveCacheUser(storageOverrides);
  return `${CACHE_PREFIX}:${resolvedOwner}:${cacheKey}`;
}

function listStorageEntries(storage, prefixFilter) {
  if (!storage || typeof storage.length !== "number") return [];
  const entries = [];
  for (let i = 0; i < storage.length; i += 1) {
    const k = storage.key(i);
    if (!k || !k.startsWith(prefixFilter)) continue;
    let ts = 0;
    try {
      const parsed = JSON.parse(storage.getItem(k) || "{}");
      ts = Number(parsed?.ts || 0);
    } catch {
      ts = 0;
    }
    entries.push({ key: k, ts });
  }
  entries.sort((a, b) => a.ts - b.ts);
  return entries;
}

function enforceMaxEntries(storage, ownerPrefix, key, maxEntries) {
  if (!storage || !maxEntries || maxEntries < 1) return;
  const colonIdx = key.indexOf(":");
  if (colonIdx === -1) return;
  const groupPrefix = `${ownerPrefix}${key.slice(0, colonIdx + 1)}`;
  const entries = listStorageEntries(storage, groupPrefix);
  while (entries.length > maxEntries) {
    const oldest = entries.shift();
    if (!oldest) break;
    try {
      storage.removeItem(oldest.key);
      memoryCache.delete(oldest.key);
    } catch {
      // ignore
    }
  }
}

function safePersistSet(storage, fullKey, serialized) {
  if (!storage) return false;
  try {
    storage.setItem(fullKey, serialized);
    return true;
  } catch {
    // Likely QuotaExceededError: evict oldest chatterly_cache_v1 entries and retry once
    try {
      const candidates = listStorageEntries(storage, `${CACHE_PREFIX}:`);
      const evictCount = Math.max(1, Math.ceil(candidates.length / 3));
      for (let i = 0; i < evictCount && i < candidates.length; i += 1) {
        storage.removeItem(candidates[i].key);
        memoryCache.delete(candidates[i].key);
      }
      storage.setItem(fullKey, serialized);
      return true;
    } catch {
      return false;
    }
  }
}

export function readClientCache(cacheKey, options = {}) {
  const {
    owner = "",
    ttlMs,
    maxStaleMs,
    now = Date.now(),
    storageOverrides = null,
  } = options;

  const policy = getCachePolicy(cacheKey);
  const resolvedTtl = ttlMs ?? policy.ttlMs;
  const resolvedMaxStale = maxStaleMs ?? policy.maxStaleMs;
  const fullKey = buildFullCacheKey(cacheKey, owner, storageOverrides);

  let record = memoryCache.get(fullKey) || null;
  if (!record) {
    const storage = getStorageByKind(policy.storage, storageOverrides);
    if (storage) {
      try {
        const raw = storage.getItem(fullKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.ts === "number" && "data" in parsed) {
            record = parsed;
            memoryCache.set(fullKey, parsed);
          }
        }
      } catch {
        // corrupt cache entry; drop cleanly
        try {
          storage.removeItem(fullKey);
        } catch {}
      }
    }
  }

  if (!record) return null;

  const ageMs = Math.max(0, now - Number(record.ts || 0));
  const fresh = ageMs < resolvedTtl;
  const staleUsable = ageMs < resolvedMaxStale;
  if (!staleUsable) return null;

  return {
    data: record.data,
    ts: record.ts,
    ageMs,
    fresh,
    staleUsable,
  };
}

export function writeClientCache(cacheKey, data, options = {}) {
  const {
    owner = "",
    now = Date.now(),
    storageOverrides = null,
  } = options;

  const policy = getCachePolicy(cacheKey);
  const resolvedOwner = normalizeCacheOwner(owner) || getActiveCacheUser(storageOverrides);
  const fullKey = `${CACHE_PREFIX}:${resolvedOwner}:${cacheKey}`;
  const record = { ts: now, data };

  memoryCache.set(fullKey, record);

  const storage = getStorageByKind(policy.storage, storageOverrides);
  if (storage) {
    try {
      const serialized = JSON.stringify(record);
      if (serialized.length <= MAX_PERSIST_BYTES) {
        safePersistSet(storage, fullKey, serialized);
        if (policy.maxEntries) {
          enforceMaxEntries(
            storage,
            `${CACHE_PREFIX}:${resolvedOwner}:`,
            cacheKey,
            policy.maxEntries
          );
        }
      }
    } catch {
      // ignore serialization failure; memory cache still holds record
    }
  }

  return record;
}

export function invalidateClientCache(keysOrPrefixes, options = {}) {
  const { owner = "", storageOverrides = null, emitEvent = true } = options;
  const targets = Array.isArray(keysOrPrefixes) ? keysOrPrefixes : [keysOrPrefixes];
  const resolvedOwner = normalizeCacheOwner(owner) || getActiveCacheUser(storageOverrides);
  const ownerPrefix = `${CACHE_PREFIX}:${resolvedOwner}:`;

  const matchesTarget = (fullKey) => {
    if (!fullKey.startsWith(ownerPrefix)) return false;
    const shortKey = fullKey.slice(ownerPrefix.length);
    return targets.some((t) =>
      String(t).endsWith(":") || String(t).endsWith("*")
        ? shortKey.startsWith(String(t).replace(/\*$/, ""))
        : shortKey === String(t)
    );
  };

  for (const k of Array.from(memoryCache.keys())) {
    if (matchesTarget(k)) memoryCache.delete(k);
  }
  for (const k of Array.from(inFlightRequests.keys())) {
    if (matchesTarget(k)) inFlightRequests.delete(k);
  }

  for (const kind of ["local", "session"]) {
    const storage = getStorageByKind(kind, storageOverrides);
    if (!storage || typeof storage.length !== "number") continue;
    const toRemove = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && matchesTarget(k)) toRemove.push(k);
    }
    for (const k of toRemove) {
      try {
        storage.removeItem(k);
      } catch {}
    }
  }

  if (emitEvent && typeof window !== "undefined") {
    try {
      window.dispatchEvent(
        new CustomEvent("chatterly-cache-invalidated", { detail: { keys: targets } })
      );
    } catch {}
  }
}

export function clearAllClientCache(storageOverrides = null) {
  memoryCache.clear();
  inFlightRequests.clear();

  for (const kind of ["local", "session"]) {
    const storage = getStorageByKind(kind, storageOverrides);
    if (!storage || typeof storage.length !== "number") continue;
    const toRemove = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && (k.startsWith(`${CACHE_PREFIX}:`) || k === ACTIVE_USER_KEY)) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      try {
        storage.removeItem(k);
      } catch {}
    }
  }

  clearUiHintCookie();
}

function stableEquals(a, b) {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * Fetches JSON with L1+L2 caching, concurrent request deduplication,
 * and optional Stale-While-Revalidate background refresh.
 */
export async function cachedFetchJson(cacheKey, urlOrFetcher, options = {}) {
  const {
    owner = "",
    force = false,
    ttlMs,
    maxStaleMs,
    revalidateOnStale = true,
    onRevalidated = null,
    fetchOptions = {},
    storageOverrides = null,
    now = Date.now(),
  } = options;

  const fullKey = buildFullCacheKey(cacheKey, owner, storageOverrides);

  const performNetworkFetch = () => {
    if (inFlightRequests.has(fullKey)) {
      return inFlightRequests.get(fullKey);
    }
    const promise = (async () => {
      try {
        let data;
        if (typeof urlOrFetcher === "function") {
          data = await urlOrFetcher();
        } else {
          const res = await fetch(urlOrFetcher, fetchOptions);
          if (!res.ok) {
            const err = new Error(`Request failed (${res.status})`);
            err.status = res.status;
            throw err;
          }
          data = await res.json();
        }
        writeClientCache(cacheKey, data, {
          owner,
          storageOverrides,
          now: Date.now(),
        });
        return data;
      } finally {
        inFlightRequests.delete(fullKey);
      }
    })();

    inFlightRequests.set(fullKey, promise);
    return promise;
  };

  if (!force) {
    const cached = readClientCache(cacheKey, {
      owner,
      ttlMs,
      maxStaleMs,
      now,
      storageOverrides,
    });
    if (cached) {
      if (cached.fresh) {
        return { data: cached.data, fromCache: true, stale: false };
      }
      if (cached.staleUsable) {
        if (revalidateOnStale) {
          performNetworkFetch()
            .then((freshData) => {
              if (
                typeof onRevalidated === "function" &&
                !stableEquals(cached.data, freshData)
              ) {
                onRevalidated(freshData);
              }
            })
            .catch(() => {
              // keep stale cache cleanly if background refresh fails
            });
        }
        return { data: cached.data, fromCache: true, stale: true };
      }
    }
  }

  const freshData = await performNetworkFetch();
  return { data: freshData, fromCache: false, stale: false };
}

/**
 * Lightweight client cookie helpers strictly for small non-sensitive UI hints
 * (never stores tokens, emails, or large payloads).
 */
export function setUiHintCookie(hints = {}, maxAgeSec = 60 * 60 * 24 * 7) {
  if (typeof document === "undefined") return;
  try {
    const existing = getUiHintCookie();
    const merged = { ...existing, ...hints };
    const encoded = encodeURIComponent(JSON.stringify(merged));
    if (encoded.length > 512) return;
    document.cookie = `${UI_HINT_COOKIE}=${encoded}; path=/; max-age=${maxAgeSec}; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

export function getUiHintCookie() {
  if (typeof document === "undefined") return {};
  try {
    const parts = (document.cookie || "").split("; ");
    const target = parts.find((p) => p.startsWith(`${UI_HINT_COOKIE}=`));
    if (!target) return {};
    const raw = decodeURIComponent(target.slice(UI_HINT_COOKIE.length + 1));
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function clearUiHintCookie() {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${UI_HINT_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // ignore
  }
}

export function getCachedUserIdentity(storageOverrides = null) {
  const hit = readClientCache("user_session", {
    owner: "global",
    storageOverrides,
  });
  return hit?.data || null;
}

export function setCachedUserIdentity(identity, storageOverrides = null) {
  if (!identity?.email) return;
  setActiveCacheUser(identity.email, storageOverrides);
  writeClientCache(
    "user_session",
    {
      email: identity.email,
      name: identity.name || "",
      image: identity.image || "",
    },
    { owner: "global", storageOverrides }
  );
}

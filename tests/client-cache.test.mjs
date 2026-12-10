import test from "node:test";
import assert from "node:assert/strict";
import {
  setActiveCacheUser,
  readClientCache,
  writeClientCache,
  invalidateClientCache,
  clearAllClientCache,
  cachedFetchJson,
} from "../lib/client-cache.js";

function createMemoryStorage({ throwOnOverKeys = Infinity } = {}) {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      if (!map.has(k) && map.size >= throwOnOverKeys) {
        const err = new Error("QuotaExceededError");
        err.name = "QuotaExceededError";
        throw err;
      }
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    clear() {
      map.clear();
    },
  };
}

test("client cache routes keys to localStorage or sessionStorage and isolates by user", () => {
  const local = createMemoryStorage();
  const session = createMemoryStorage();
  const storageOverrides = { local, session };

  clearAllClientCache(storageOverrides);
  setActiveCacheUser("alice@example.com", storageOverrides);

  writeClientCache("profile", { name: "Alice" }, { storageOverrides, now: 1000 });
  writeClientCache("notifications", { unreadCount: 2 }, { storageOverrides, now: 1000 });

  assert.ok(local.getItem("chatterly_cache_v1:alice@example.com:profile"));
  assert.equal(session.getItem("chatterly_cache_v1:alice@example.com:profile"), null);
  assert.ok(session.getItem("chatterly_cache_v1:alice@example.com:notifications"));

  // Switching to a different user must not read Alice's entries
  setActiveCacheUser("bob@example.com", storageOverrides);
  assert.equal(readClientCache("profile", { storageOverrides, now: 1200 }), null);
  assert.deepEqual(
    readClientCache("profile", { owner: "alice@example.com", storageOverrides, now: 1200 })?.data,
    { name: "Alice" }
  );

  clearAllClientCache(storageOverrides);
});

test("cachedFetchJson skips network when fresh and deduplicates concurrent misses", async () => {
  const storageOverrides = {
    local: createMemoryStorage(),
    session: createMemoryStorage(),
  };
  clearAllClientCache(storageOverrides);

  let fetchCalls = 0;
  const fetcher = async () => {
    fetchCalls += 1;
    await new Promise((r) => setTimeout(r, 15));
    return { chats: [{ id: "c1" }] };
  };

  // Two concurrent cold calls must coalesce into one fetch
  const [r1, r2] = await Promise.all([
    cachedFetchJson("ai_chats", fetcher, { owner: "u1@test.com", storageOverrides }),
    cachedFetchJson("ai_chats", fetcher, { owner: "u1@test.com", storageOverrides }),
  ]);

  assert.equal(fetchCalls, 1);
  assert.equal(r1.fromCache, false);
  assert.equal(r2.fromCache, false);
  assert.deepEqual(r1.data, { chats: [{ id: "c1" }] });

  // Subsequent warm call inside TTL skips network completely
  const r3 = await cachedFetchJson("ai_chats", fetcher, {
    owner: "u1@test.com",
    storageOverrides,
  });
  assert.equal(fetchCalls, 1);
  assert.equal(r3.fromCache, true);
  assert.equal(r3.stale, false);

  clearAllClientCache(storageOverrides);
});

test("cachedFetchJson returns stale cache immediately and notifies onRevalidated", async () => {
  const storageOverrides = {
    local: createMemoryStorage(),
    session: createMemoryStorage(),
  };
  clearAllClientCache(storageOverrides);

  const t0 = 1_000_000;
  writeClientCache("friends", { friends: ["Old"] }, {
    owner: "u2@test.com",
    storageOverrides,
    now: t0,
  });

  let revalidatedPayload = null;
  const out = await cachedFetchJson(
    "friends",
    async () => ({ friends: ["Old", "New"] }),
    {
      owner: "u2@test.com",
      storageOverrides,
      now: t0 + 120_000, // beyond 90s TTL, within 20m maxStaleMs
      onRevalidated: (fresh) => {
        revalidatedPayload = fresh;
      },
    }
  );

  assert.equal(out.fromCache, true);
  assert.equal(out.stale, true);
  assert.deepEqual(out.data, { friends: ["Old"] });

  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(revalidatedPayload, { friends: ["Old", "New"] });

  clearAllClientCache(storageOverrides);
});

test("enforceMaxEntries caps cached conversations and QuotaExceededError evicts cleanly", () => {
  const local = createMemoryStorage({ throwOnOverKeys: 2 });
  const session = createMemoryStorage();
  const storageOverrides = { local, session };
  clearAllClientCache(storageOverrides);

  for (let i = 1; i <= 8; i += 1) {
    writeClientCache(`conversation:c${i}`, { i }, {
      owner: "u3@test.com",
      storageOverrides,
      now: 1000 + i,
    });
  }

  // Max 6 conversation entries retained in sessionStorage (c3..c8)
  assert.equal(session.getItem("chatterly_cache_v1:u3@test.com:conversation:c1"), null);
  assert.equal(session.getItem("chatterly_cache_v1:u3@test.com:conversation:c2"), null);
  assert.ok(session.getItem("chatterly_cache_v1:u3@test.com:conversation:c8"));

  // Quota eviction in localStorage recovers gracefully
  writeClientCache("profile", { a: 1 }, { owner: "u3@test.com", storageOverrides, now: 10 });
  writeClientCache("bookmarks", { b: 2 }, { owner: "u3@test.com", storageOverrides, now: 20 });
  writeClientCache("analytics", { c: 3 }, { owner: "u3@test.com", storageOverrides, now: 30 });
  assert.ok(local.getItem("chatterly_cache_v1:u3@test.com:analytics"));

  invalidateClientCache(["conversation:"], {
    owner: "u3@test.com",
    storageOverrides,
    emitEvent: false,
  });
  assert.equal(session.getItem("chatterly_cache_v1:u3@test.com:conversation:c8"), null);

  clearAllClientCache(storageOverrides);
});

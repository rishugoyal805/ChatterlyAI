import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeEmail,
  isValidEmail,
  validatePasswordStrength,
} from "../lib/validation.js";
import { checkRateLimit, getClientIp } from "../lib/rate-limit.js";
import { setTypingStatus, getTypingUsers } from "../lib/typing-store.js";
import { ensureIndexes } from "../lib/mongodb.js";
import { stripMarkdownForSpeech } from "../lib/browser-notify.js";

test("normalizeEmail trims and lowercases strings", () => {
  assert.equal(normalizeEmail("  User@Example.COM "), "user@example.com");
  assert.equal(normalizeEmail(null), "");
});

test("isValidEmail validates basic email format", () => {
  assert.equal(isValidEmail("alice@example.com"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail("missing@domain"), false);
  assert.equal(isValidEmail(""), false);
});

test("validatePasswordStrength enforces length, uppercase, digit, special char", () => {
  assert.equal(validatePasswordStrength("Strong1!"), true);
  assert.equal(validatePasswordStrength("weak1!"), false);
  assert.equal(validatePasswordStrength("NoNumber!"), false);
  assert.equal(validatePasswordStrength("NoSpecial1"), false);
  assert.equal(validatePasswordStrength("Short1!"), false);
});

test("getClientIp extracts first forwarded IP or falls back", () => {
  const req1 = new Request("http://localhost", {
    headers: { "x-forwarded-for": "203.0.113.1, 10.0.0.1" },
  });
  assert.equal(getClientIp(req1), "203.0.113.1");

  const req2 = new Request("http://localhost", {
    headers: { "x-real-ip": "198.51.100.2" },
  });
  assert.equal(getClientIp(req2), "198.51.100.2");

  const req3 = new Request("http://localhost");
  assert.equal(getClientIp(req3), "unknown");
});

test("checkRateLimit enforces limits and sets TTL on first request", async () => {
  let count = 0;
  let expiredWith = null;
  const mockRedis = {
    async incr() {
      count += 1;
      return count;
    },
    async expire(_key, seconds) {
      expiredWith = seconds;
    },
  };

  const first = await checkRateLimit("k", 2, 60, mockRedis);
  assert.deepEqual(first, { allowed: true, remaining: 1 });
  assert.equal(expiredWith, 60);

  const second = await checkRateLimit("k", 2, 60, mockRedis);
  assert.deepEqual(second, { allowed: true, remaining: 0 });

  const third = await checkRateLimit("k", 2, 60, mockRedis);
  assert.deepEqual(third, { allowed: false, remaining: 0 });
});

test("checkRateLimit fails open when Redis throws", async () => {
  const brokenRedis = {
    async incr() {
      throw new Error("Redis unavailable");
    },
  };

  const res = await checkRateLimit("k", 5, 60, brokenRedis);
  assert.deepEqual(res, { allowed: true, remaining: 5 });
});

test("typing store tracks active typers excluding caller and clears status", async () => {
  const boxId = "box-test-1";
  await setTypingStatus(boxId, "alice@example.com", true, 5);
  await setTypingStatus(boxId, "bob@example.com", true, 5);

  const forBob = await getTypingUsers(boxId, "bob@example.com");
  assert.deepEqual(forBob, ["alice@example.com"]);

  await setTypingStatus(boxId, "alice@example.com", false, 5);
  const afterClear = await getTypingUsers(boxId, "bob@example.com");
  assert.deepEqual(afterClear, []);
});

test("ensureIndexes creates expected indexes and tolerates individual warnings", async () => {
  const created = [];
  const mockDb = {
    collection(name) {
      return {
        async createIndex(key, options) {
          if (name === "notifications") {
            throw new Error("IndexOptionsConflict");
          }
          created.push({ name, key, options });
          return options.name;
        },
      };
    },
  };

  const results = await ensureIndexes(mockDb);
  assert.equal(results.length, 12);
  assert.ok(created.some((entry) => entry.name === "users" && entry.options.unique));
  assert.ok(created.some((entry) => entry.name === "chatboxes"));
  assert.ok(created.some((entry) => entry.name === "bookmarks"));
  assert.ok(created.some((entry) => entry.name === "password_resets" && entry.options.expireAfterSeconds === 0));
  assert.ok(
    results.some((r) => r.collection === "notifications" && r.status === "warning")
  );
});

test("stripMarkdownForSpeech strips fenced code, links, and formatting cleanly", () => {
  const input = "# Hello **World**!\nCheck [this link](https://example.com) and `inline()`.\n```js\nconsole.log(1);\n```";
  const output = stripMarkdownForSpeech(input);
  assert.equal(output.includes("**"), false);
  assert.equal(output.includes("https://example.com"), false);
  assert.ok(output.includes("Hello World"));
  assert.ok(output.includes("this link"));
  assert.ok(output.includes("Code block."));
});

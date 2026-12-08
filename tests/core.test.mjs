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
import { sendEmail } from "../lib/mailer.js";
import {
  buildConversationHistory,
  buildUserContextPayload,
} from "../lib/ai-context.js";
import { resolveSocketUrl } from "../lib/socket-config.js";
import {
  extractSocketHttpOrigin,
  getInternalSecretHeaders,
} from "../lib/internal-auth.js";
import { calculateSm2NextState } from "../lib/sm2.js";
import {
  tokenizeForRag,
  rankRelevantChunks,
  formatDocumentContextForPrompt,
} from "../lib/study-doc-rag.js";
import {
  getSidebarWidthBounds,
  getStudyRoomWidthBounds,
  clampPaneWidth,
} from "../lib/pane-limits.js";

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
  assert.equal(results.length, 20);
  assert.ok(created.some((entry) => entry.name === "users" && entry.options.unique));
  assert.ok(created.some((entry) => entry.name === "chatboxes"));
  assert.ok(created.some((entry) => entry.name === "bookmarks"));
  assert.ok(created.some((entry) => entry.name === "study_doc_chunks"));
  assert.ok(created.some((entry) => entry.name === "study_decks"));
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

test("sendEmail returns sent: false gracefully when provider is unconfigured", async () => {
  const prev = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    const res = await sendEmail({
      to: "user@example.com",
      subject: "Test",
      text: "Hello",
    });
    assert.equal(res.sent, false);
  } finally {
    if (prev !== undefined) process.env.RESEND_API_KEY = prev;
  }
});

test("buildConversationHistory filters placeholders, maps roles, and avoids duplicate tail", () => {
  const sample = [
    { role: "system", text: "Start A Conversation" },
    { role: "user", senderName: "alice@example.com", text: "Hello there" },
    { role: "bot", text: "Hi Alice! How can I help?" },
    { role: "user", senderEmail: "bob@example.com", deleted: true, text: "This message was deleted" },
    { role: "ai", isImg: true, text: "sunset over mountains" },
    { role: "user", senderEmail: "alice@example.com", text: "@ai summarize this" },
  ];

  const history = buildConversationHistory(sample, {
    currentPrompt: "summarize this",
    nameByEmail: { "alice@example.com": "Alice" },
  });

  assert.equal(history.length, 3);
  assert.deepEqual(history[0], { role: "user", sender: "Alice", content: "Hello there" });
  assert.deepEqual(history[1], {
    role: "assistant",
    sender: "ChatterlyAI",
    content: "Hi Alice! How can I help?",
  });
  assert.deepEqual(history[2], {
    role: "assistant",
    sender: "ChatterlyAI",
    content: "[Generated image: sunset over mountains]",
  });
});

test("buildUserContextPayload normalizes, deduplicates, and caps context fields", () => {
  const ctx = buildUserContextPayload({
    name: "  Rishu  ",
    preferredMode: "Code Expert",
    chatTitle: "Next.js Auth",
    tags: ["react", "react", "  auth ", ""],
    recentNotes: ["Note 1", "Note 1", "Note 2", "Note 3", "Note 4"],
  });

  assert.equal(ctx.name, "Rishu");
  assert.equal(ctx.preferred_mode, "Code Expert");
  assert.equal(ctx.chat_title, "Next.js Auth");
  assert.deepEqual(ctx.tags, ["react", "auth"]);
  assert.deepEqual(ctx.recent_notes, ["Note 1", "Note 2", "Note 3"]);
});

test("resolveSocketUrl supports unified namespace server and legacy split URLs", () => {
  const prevUnified = process.env.NEXT_PUBLIC_SOCKET_BACKEND_URL;
  const prevAi = process.env.NEXT_PUBLIC_AI_SOCKET_BACKEND_URL;
  const prevChat = process.env.NEXT_PUBLIC_CHAT_SOCKET_BACKEND_URL;

  try {
    process.env.NEXT_PUBLIC_SOCKET_BACKEND_URL = "https://sockets.example.com/";
    assert.equal(resolveSocketUrl("ai"), "https://sockets.example.com/ai");
    assert.equal(resolveSocketUrl("chat"), "https://sockets.example.com/chat");

    delete process.env.NEXT_PUBLIC_SOCKET_BACKEND_URL;
    process.env.NEXT_PUBLIC_AI_SOCKET_BACKEND_URL = "https://ai-sock.example.com";
    process.env.NEXT_PUBLIC_CHAT_SOCKET_BACKEND_URL = "https://chat-sock.example.com";
    assert.equal(resolveSocketUrl("ai"), "https://ai-sock.example.com");
    assert.equal(resolveSocketUrl("chat"), "https://chat-sock.example.com");
  } finally {
    if (prevUnified === undefined) delete process.env.NEXT_PUBLIC_SOCKET_BACKEND_URL;
    else process.env.NEXT_PUBLIC_SOCKET_BACKEND_URL = prevUnified;
    if (prevAi === undefined) delete process.env.NEXT_PUBLIC_AI_SOCKET_BACKEND_URL;
    else process.env.NEXT_PUBLIC_AI_SOCKET_BACKEND_URL = prevAi;
    if (prevChat === undefined) delete process.env.NEXT_PUBLIC_CHAT_SOCKET_BACKEND_URL;
    else process.env.NEXT_PUBLIC_CHAT_SOCKET_BACKEND_URL = prevChat;
  }
});

test("extractSocketHttpOrigin strips namespace paths and getInternalSecretHeaders adds secret", () => {
  assert.equal(
    extractSocketHttpOrigin("https://sockets.example.com/ai/"),
    "https://sockets.example.com"
  );

  const prevSecret = process.env.INTERNAL_API_SECRET;
  try {
    process.env.INTERNAL_API_SECRET = "top-secret-key";
    assert.deepEqual(getInternalSecretHeaders(), {
      "X-Internal-Secret": "top-secret-key",
    });
    delete process.env.INTERNAL_API_SECRET;
    assert.deepEqual(getInternalSecretHeaders(), {});
  } finally {
    if (prevSecret === undefined) delete process.env.INTERNAL_API_SECRET;
    else process.env.INTERNAL_API_SECRET = prevSecret;
  }
});

test("calculateSm2NextState advances intervals on good/easy and resets on again", () => {
  const now = new Date("2026-12-08T10:00:00Z");
  const firstGood = calculateSm2NextState({}, "good", now);
  assert.equal(firstGood.repetitions, 1);
  assert.equal(firstGood.intervalDays, 1);

  const secondGood = calculateSm2NextState(firstGood, "good", now);
  assert.equal(secondGood.repetitions, 2);
  assert.equal(secondGood.intervalDays, 6);

  const thirdEasy = calculateSm2NextState(secondGood, "easy", now);
  assert.equal(thirdEasy.repetitions, 3);
  assert.ok(thirdEasy.intervalDays >= 15);

  const lapsed = calculateSm2NextState(thirdEasy, "again", now);
  assert.equal(lapsed.repetitions, 0);
  assert.equal(lapsed.intervalDays, 1);
});

test("rankRelevantChunks retrieves matching PDF pages and formats citations cleanly", () => {
  const chunks = [
    { fileName: "OS_Notes.pdf", pageNumber: 1, text: "Course syllabus and grading breakdown." },
    { fileName: "OS_Notes.pdf", pageNumber: 4, text: "Deadlock prevention avoids circular wait, hold and wait, and mutual exclusion." },
    { fileName: "OS_Notes.pdf", pageNumber: 9, text: "Virtual memory paging uses page tables and TLB hits." },
  ];

  assert.ok(tokenizeForRag("What is deadlock prevention?").includes("deadlock"));
  const top = rankRelevantChunks(chunks, "Explain deadlock circular wait", 2);
  assert.equal(top[0].pageNumber, 4);

  const promptBlock = formatDocumentContextForPrompt(top);
  assert.ok(promptBlock.includes("[Source: OS_Notes.pdf · p.4]"));
});

test("pane limit bounds scale cleanly across screen widths and clamp safely", () => {
  const laptopSidebar = getSidebarWidthBounds(1024);
  assert.equal(laptopSidebar.min, 200);
  assert.equal(laptopSidebar.max, 307);

  const ultrawideSidebar = getSidebarWidthBounds(2560);
  assert.equal(ultrawideSidebar.max, 420);

  const roomLaptop = getStudyRoomWidthBounds(1280, 240);
  assert.equal(roomLaptop.min, 300);
  assert.ok(roomLaptop.max <= 650);

  assert.equal(clampPaneWidth(120, laptopSidebar), 200);
  assert.equal(clampPaneWidth(999, laptopSidebar), 307);
  assert.equal(clampPaneWidth(260, laptopSidebar), 260);
});

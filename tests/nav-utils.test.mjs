import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeCallbackUrl } from "../lib/nav-utils.js";

test("sanitizeCallbackUrl allows safe relative workspace paths", () => {
  assert.equal(sanitizeCallbackUrl("/chat?invite=abc123"), "/chat?invite=abc123");
  assert.equal(sanitizeCallbackUrl("/share/67a123"), "/share/67a123");
  assert.equal(sanitizeCallbackUrl("  /ask-doubt?convoId=123  "), "/ask-doubt?convoId=123");
});

test("sanitizeCallbackUrl rejects external and protocol-relative URLs", () => {
  assert.equal(sanitizeCallbackUrl("https://evil.example/phish"), "/dashboard");
  assert.equal(sanitizeCallbackUrl("//evil.example"), "/dashboard");
  assert.equal(sanitizeCallbackUrl("/\\evil.example"), "/dashboard");
  assert.equal(sanitizeCallbackUrl("javascript:alert(1)"), "/dashboard");
  assert.equal(sanitizeCallbackUrl(null), "/dashboard");
});

import test from "node:test";
import assert from "node:assert/strict";
import { getBlockedEmailSet, isEitherBlocked } from "../lib/block-utils.js";

test("getBlockedEmailSet normalizes and deduplicates blocked emails", () => {
  const set = getBlockedEmailSet({
    blockedUsers: ["Alice@Example.com", " bob@example.com ", "", null],
  });
  assert.equal(set.has("alice@example.com"), true);
  assert.equal(set.has("bob@example.com"), true);
  assert.equal(set.size, 2);
});

test("isEitherBlocked detects directional and mutual blocks cleanly", () => {
  const userA = {
    email: "Alice@example.com",
    blockedUsers: ["bob@example.com"],
  };
  const userB = {
    email: "Bob@example.com",
    blockedUsers: [],
  };
  const userC = {
    email: "charlie@example.com",
    blockedUsers: [],
  };

  assert.deepEqual(isEitherBlocked(userA, userB), {
    aBlockedB: true,
    bBlockedA: false,
    eitherBlocked: true,
  });

  assert.deepEqual(isEitherBlocked(userB, userA), {
    aBlockedB: false,
    bBlockedA: true,
    eitherBlocked: true,
  });

  assert.deepEqual(isEitherBlocked(userB, userC), {
    aBlockedB: false,
    bBlockedA: false,
    eitherBlocked: false,
  });
});

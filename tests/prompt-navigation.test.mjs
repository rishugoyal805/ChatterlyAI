import test from "node:test";
import assert from "node:assert/strict";
import {
  getUserPromptIndices,
  resolvePromptStep,
} from "../lib/prompt-navigation.js";

test("getUserPromptIndices collects only matching user-sent message indices", () => {
  const aiMsgs = [
    { role: "user", text: "q1" },
    { role: "ai", text: "a1" },
    { role: "user", text: "q2" },
    { role: "bot", text: "a2" },
  ];
  assert.deepEqual(getUserPromptIndices(aiMsgs), [0, 2]);

  const chatMsgs = [
    { senderEmail: "me@test.com", text: "hi" },
    { senderEmail: "friend@test.com", text: "hey" },
    { senderEmail: "AI", isAI: true, text: "ai reply" },
    { senderEmail: "me@test.com", text: "how are you" },
  ];
  assert.deepEqual(
    getUserPromptIndices(
      chatMsgs,
      (m) => m.senderEmail === "me@test.com" && !m.isAI && m.senderEmail !== "AI"
    ),
    [0, 3]
  );
});

test("resolvePromptStep steps sequentially forward and backward cleanly", () => {
  const promptIndices = [0, 2, 5, 8];

  // Starting from AI reply below prompt #2 (anchorMsgIdx = 3), Up lands on prompt #2 (index 2)
  const firstUp = resolvePromptStep({
    promptIndices,
    currentCursor: null,
    direction: -1,
    anchorMsgIdx: 3,
    canLoadOlder: false,
  });
  assert.deepEqual(firstUp, { cursor: 1, msgIndex: 2, shouldLoadOlder: false });

  // Stepping Up again lands on prompt #1 (index 0)
  const secondUp = resolvePromptStep({
    promptIndices,
    currentCursor: firstUp.cursor,
    direction: -1,
    canLoadOlder: false,
  });
  assert.deepEqual(secondUp, { cursor: 0, msgIndex: 0, shouldLoadOlder: false });

  // Stepping Down moves back to cursor 1 (index 2)
  const backDown = resolvePromptStep({
    promptIndices,
    currentCursor: secondUp.cursor,
    direction: 1,
    canLoadOlder: false,
  });
  assert.deepEqual(backDown, { cursor: 1, msgIndex: 2, shouldLoadOlder: false });
});

test("resolvePromptStep requests older messages when stepping Up at oldest loaded prompt", () => {
  const step = resolvePromptStep({
    promptIndices: [1, 3, 5],
    currentCursor: 0,
    direction: -1,
    canLoadOlder: true,
  });
  assert.equal(step.shouldLoadOlder, true);
  assert.equal(step.cursor, 0);
});

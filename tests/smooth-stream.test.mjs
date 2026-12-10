import test from "node:test";
import assert from "node:assert/strict";
import { computeRevealStep, createSmoothTextRevealer } from "../lib/smooth-stream.js";

test("computeRevealStep scales reveal rate smoothly with backlog size", () => {
  assert.equal(computeRevealStep(0), 0);
  assert.equal(computeRevealStep(12), 2);
  assert.equal(computeRevealStep(60), 4);
  assert.ok(computeRevealStep(200) >= 16);
  assert.ok(computeRevealStep(1200) >= 150);
});

test("createSmoothTextRevealer drains pushed text cleanly to completion", async () => {
  const frames = [];
  const revealer = createSmoothTextRevealer({
    onUpdate: (txt) => frames.push(txt),
  });

  const sample = "Here is a smooth step-by-step explanation of WebSockets.";
  revealer.pushTarget(sample.slice(0, 18));
  revealer.pushTarget(sample);

  const finalOut = await revealer.finish();
  assert.equal(finalOut, sample);
  assert.ok(frames.length >= 2);
  assert.equal(frames[frames.length - 1], sample);
});

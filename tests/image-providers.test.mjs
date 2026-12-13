import test from "node:test";
import assert from "node:assert/strict";
import {
  detectImageMimeType,
  generateFreeTierImage,
  generateWithPollinations,
} from "../lib/image-providers.js";

function makeFakePngBuffer(size = 1024) {
  const buf = Buffer.alloc(size, 0x11);
  buf[0] = 0x89;
  buf[1] = 0x50;
  buf[2] = 0x4e;
  buf[3] = 0x47;
  return buf;
}

function makeFakeJpegBuffer(size = 1024) {
  const buf = Buffer.alloc(size, 0x22);
  buf[0] = 0xff;
  buf[1] = 0xd8;
  buf[2] = 0xff;
  return buf;
}

test("detectImageMimeType sniffs PNG and JPEG magic bytes accurately", () => {
  assert.equal(detectImageMimeType("application/octet-stream", makeFakePngBuffer()), "image/png");
  assert.equal(detectImageMimeType("image/png", makeFakeJpegBuffer()), "image/jpeg");
});

test("generateFreeTierImage skips unconfigured keys and succeeds via zero-key Pollinations", async () => {
  const jpegBuf = makeFakeJpegBuffer(1200);
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(url);
    return {
      ok: true,
      status: 200,
      headers: { get: (k) => (k.toLowerCase() === "content-type" ? "image/jpeg" : null) },
      arrayBuffer: async () => jpegBuf,
    };
  };

  const out = await generateFreeTierImage("sunrise mountains", {
    env: {},
    fetchImpl: fakeFetch,
  });

  assert.equal(out.ok, true);
  assert.equal(out.provider, "pollinations-zimage");
  assert.match(out.image, /^data:image\/jpeg;base64,/);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /image\.pollinations\.ai\/prompt\/sunrise%20mountains/);
});

test("generateFreeTierImage falls back from Hugging Face 402 error to Pollinations", async () => {
  const pngBuf = makeFakePngBuffer(1024);
  const visited = [];
  const fakeFetch = async (url) => {
    visited.push(url);
    if (url.includes("router.huggingface.co")) {
      return {
        ok: false,
        status: 402,
        headers: { get: () => "application/json" },
        text: async () => '{"error":"Payment Required"}',
      };
    }
    return {
      ok: true,
      status: 200,
      headers: { get: () => "image/png" },
      arrayBuffer: async () => pngBuf,
    };
  };

  const out = await generateFreeTierImage("botanical desk", {
    env: { HF_API_KEY: "hf_dummy" },
    fetchImpl: fakeFetch,
  });

  assert.equal(out.ok, true);
  assert.equal(out.provider, "pollinations-zimage");
  assert.equal(visited.length, 2); // HF fal-ai -> Pollinations zimage
});

test("generateFreeTierImage uses Cloudflare Workers AI first when keys are provided", async () => {
  const b64 = makeFakeJpegBuffer(900).toString("base64");
  const visited = [];
  const fakeFetch = async (url) => {
    visited.push(url);
    return {
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => ({ success: true, result: { image: b64 } }),
    };
  };

  const out = await generateFreeTierImage("clean architecture diagram", {
    env: { CLOUDFLARE_ACCOUNT_ID: "acc123", CLOUDFLARE_API_TOKEN: "tok123" },
    fetchImpl: fakeFetch,
  });

  assert.equal(out.ok, true);
  assert.equal(out.provider, "cloudflare-flux-schnell");
  assert.equal(visited.length, 1);
  assert.match(visited[0], /api\.cloudflare\.com\/client\/v4\/accounts\/acc123\/ai\/run\/@cf\/black-forest-labs\/flux-1-schnell/);
});

test("generateWithPollinations rejects HTML error pages safely", async () => {
  const htmlErr = Buffer.from("<!doctype html><html><body>502 Bad Gateway</body></html>".repeat(20));
  const fakeFetch = async () => ({
    ok: true,
    status: 200,
    headers: { get: () => "text/html" },
    arrayBuffer: async () => htmlErr,
  });

  const res = await generateWithPollinations("test prompt", {}, fakeFetch);
  assert.equal(res.ok, false);
  assert.match(res.reason, /invalid image response/);
});

test("generateWithPollinations surfaces rate limit reason and stops retrying immediately on 402", async () => {
  let calls = 0;
  const fakeFetch = async () => {
    calls += 1;
    return {
      ok: false,
      status: 402,
      headers: { get: () => "application/json" },
      text: async () =>
        JSON.stringify({
          status: 402,
          error: { message: "Free limit reached: 1 image every 45 seconds per IP. Retry after 12s" },
        }),
    };
  };

  const res = await generateWithPollinations("test prompt", {}, fakeFetch);
  assert.equal(res.ok, false);
  assert.equal(calls, 1);
  assert.match(res.reason, /Free limit reached/);
});

test("generateFreeTierImage omits HF credit JSON and surfaces clean 429 retry hint", async () => {
  const fakeFetch = async (url) => {
    if (url.includes("router.huggingface.co")) {
      return {
        ok: false,
        status: 402,
        headers: { get: () => "application/json" },
        text: async () => '{"error":"Purchase pre-paid credits"}',
      };
    }
    return {
      ok: false,
      status: 402,
      headers: { get: () => "application/json" },
      text: async () =>
        JSON.stringify({
          status: 402,
          error: { message: "Free limit reached: 1 image every 45 seconds per IP. Retry after 12s" },
        }),
    };
  };

  const out = await generateFreeTierImage("doremon", {
    env: { HF_API_KEY: "hf_dummy" },
    fetchImpl: fakeFetch,
  });

  assert.equal(out.ok, false);
  assert.equal(out.status, 429);
  assert.equal(out.retryAfterSec, 12);
  assert.doesNotMatch(out.error, /Purchase pre-paid credits/);
  assert.match(out.error, /Retry after 12s/);
});

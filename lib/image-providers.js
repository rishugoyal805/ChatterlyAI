/**
 * Multi-provider free-tier image generation pipeline:
 * 1. Cloudflare Workers AI (optional free 10k neurons/day: CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN)
 * 2. Hugging Face Router (optional HF_API_KEY: FLUX.1-schnell -> SDXL)
 * 3. Pollinations.ai (zero-key free fallback, or optional POLLINATIONS_API_KEY)
 */

const DEFAULT_TIMEOUT_MS = 18000;

export function detectImageMimeType(headerContentType = "", buffer = null) {
  if (buffer && buffer.length >= 12) {
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      return "image/png";
    }
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return "image/jpeg";
    }
    if (
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46 &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
      return "image/webp";
    }
  }

  const normalized = String(headerContentType || "").split(";")[0].trim().toLowerCase();
  if (normalized.startsWith("image/") && normalized !== "image/svg+xml") {
    return normalized;
  }
  return "image/png";
}

function isLikelyImagePayload(headerContentType = "", buffer = null) {
  if (!buffer || buffer.length < 512) return false;
  const ct = String(headerContentType || "").toLowerCase();
  if (ct.includes("text/html") || ct.includes("application/json")) return false;
  const headText = buffer.subarray(0, 64).toString("utf8").trimStart().toLowerCase();
  if (headText.startsWith("<!doctype") || headText.startsWith("<html") || headText.startsWith("{")) {
    return false;
  }
  if (
    (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) ||
    (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) ||
    (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46)
  ) {
    return true;
  }
  return ct.startsWith("image/");
}

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function generateWithCloudflare(prompt, env = process.env, fetchImpl = fetch) {
  const accountId = env?.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = env?.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) {
    return { ok: false, skipped: true, reason: "Cloudflare keys not configured" };
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    accountId
  )}/ai/run/@cf/black-forest-labs/flux-1-schnell`;

  try {
    const res = await fetchWithTimeout(
      endpoint,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt, steps: 4 }),
      },
      20000,
      fetchImpl
    );

    const ct = res.headers.get("content-type") || "";
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return { ok: false, reason: `Cloudflare HTTP ${res.status}: ${errText.slice(0, 140)}` };
    }

    if (ct.includes("application/json")) {
      const data = await res.json();
      const b64 = data?.result?.image;
      if (!b64) {
        return { ok: false, reason: "Cloudflare returned empty image JSON" };
      }
      const buf = Buffer.from(b64, "base64");
      const mime = detectImageMimeType("image/jpeg", buf);
      return {
        ok: true,
        provider: "cloudflare-flux-schnell",
        dataUrl: `data:${mime};base64,${b64}`,
      };
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (!isLikelyImagePayload(ct, buf)) {
      return { ok: false, reason: "Cloudflare returned invalid image bytes" };
    }
    const mime = detectImageMimeType(ct, buf);
    return {
      ok: true,
      provider: "cloudflare-flux-schnell",
      dataUrl: `data:${mime};base64,${buf.toString("base64")}`,
    };
  } catch (err) {
    return { ok: false, reason: `Cloudflare error: ${err?.message || "timeout"}` };
  }
}

let hfCreditCooldownUntil = 0;

export async function generateWithHuggingFace(prompt, env = process.env, fetchImpl = fetch) {
  const apiKey = (
    env?.HF_API_KEY ||
    env?.HUGGINGFACE_API_KEY ||
    env?.HF_TOKEN ||
    env?.hf_api_key ||
    ""
  ).trim();
  if (!apiKey) {
    return { ok: false, skipped: true, reason: "HF_API_KEY not configured" };
  }
  if (fetchImpl === fetch && Date.now() < hfCreditCooldownUntil) {
    return { ok: false, skipped: true, reason: "Hugging Face credits exhausted (cooldown)" };
  }

  try {
    const res = await fetchWithTimeout(
      "https://router.huggingface.co/fal-ai/fal-ai/flux/schnell",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Accept: "image/png, application/json",
        },
        body: JSON.stringify({ prompt }),
      },
      10000,
      fetchImpl
    );

    const ct = res.headers.get("content-type") || "";
    if (!res.ok) {
      if ((res.status === 402 || res.status === 401) && fetchImpl === fetch) {
        hfCreditCooldownUntil = Date.now() + 10 * 60_000;
      }
      const errText = await res.text().catch(() => "");
      return {
        ok: false,
        creditExhausted: res.status === 402 || res.status === 401,
        reason: `HF fal-ai (${res.status}): ${errText.slice(0, 120)}`,
      };
    }

    if (ct.includes("application/json")) {
      const data = await res.json();
      const imageUrl = data?.images?.[0]?.url || data?.image?.url || data?.url;
      if (typeof imageUrl === "string" && /^https?:\/\//i.test(imageUrl)) {
        const imgRes = await fetchWithTimeout(imageUrl, {}, 10000, fetchImpl);
        if (imgRes.ok) {
          const imgCt = imgRes.headers.get("content-type") || "";
          const buf = Buffer.from(await imgRes.arrayBuffer());
          if (isLikelyImagePayload(imgCt, buf)) {
            const mime = detectImageMimeType(imgCt, buf);
            return {
              ok: true,
              provider: "huggingface:fal-ai-flux-schnell",
              dataUrl: `data:${mime};base64,${buf.toString("base64")}`,
            };
          }
        }
      }
      return { ok: false, reason: "HF fal-ai: empty image URL in JSON response" };
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (!isLikelyImagePayload(ct, buf)) {
      return { ok: false, reason: "HF fal-ai: non-image response" };
    }

    const mime = detectImageMimeType(ct, buf);
    return {
      ok: true,
      provider: "huggingface:fal-ai-flux-schnell",
      dataUrl: `data:${mime};base64,${buf.toString("base64")}`,
    };
  } catch (err) {
    return { ok: false, reason: `HF fal-ai: ${err?.message || "failed"}` };
  }
}

export async function generateWithPollinations(prompt, env = process.env, fetchImpl = fetch) {
  const apiKey = env?.POLLINATIONS_API_KEY?.trim();
  const encoded = encodeURIComponent(prompt);
  const candidates = [];

  if (apiKey) {
    candidates.push(
      {
        url: `https://gen.pollinations.ai/image/${encoded}?width=1024&height=1024&model=zimage&nologo=true&enhance=true`,
        headers: { Authorization: `Bearer ${apiKey}` },
        label: "pollinations-zimage",
      },
      {
        url: `https://gen.pollinations.ai/image/${encoded}?width=1024&height=1024&model=flux&nologo=true&enhance=true`,
        headers: { Authorization: `Bearer ${apiKey}` },
        label: "pollinations-flux",
      }
    );
  }

  candidates.push(
    {
      url: `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=1024&model=zimage&nologo=true&enhance=true`,
      headers: {},
      label: "pollinations-zimage",
    },
    {
      url: `https://image.pollinations.ai/prompt/${encoded}?width=1024&height=1024&model=flux&nologo=true&enhance=true`,
      headers: {},
      label: "pollinations-flux",
    }
  );

  const errors = [];
  for (const candidate of candidates) {
    try {
      const res = await fetchWithTimeout(
        candidate.url,
        {
          method: "GET",
          headers: {
            Accept: "image/*,*/*;q=0.8",
            ...candidate.headers,
          },
        },
        22000,
        fetchImpl
      );
      const ct = res.headers.get("content-type") || "";
      if (!res.ok) {
        if (res.status === 402 || res.status === 429) {
          const errBody = typeof res.text === "function" ? await res.text().catch(() => "") : "";
          let msg = "";
          try {
            const parsed = JSON.parse(errBody || "{}");
            msg = String(parsed?.error?.message || "");
          } catch {}
          const retryMatch = msg.match(/retry\s+after\s+(\d+)\s*s/i);
          const retryAfterSec = retryMatch ? parseInt(retryMatch[1], 10) : 25;
          return {
            ok: false,
            rateLimited: true,
            retryAfterSec,
            reason:
              msg ||
              `Free image rate limit reached (1 image every 45s). Please retry in ~${retryAfterSec}s.`,
          };
        }
        errors.push(`${candidate.label} (${res.status})`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (!isLikelyImagePayload(ct, buf)) {
        errors.push(`${candidate.label}: invalid image response`);
        continue;
      }
      const mime = detectImageMimeType(ct, buf);
      return {
        ok: true,
        provider: candidate.label,
        dataUrl: `data:${mime};base64,${buf.toString("base64")}`,
      };
    } catch (err) {
      errors.push(`${candidate.label}: ${err?.message || "timeout"}`);
    }
  }

  return { ok: false, reason: errors.join(" | ") || "Pollinations failed" };
}

/**
 * Generates an image using free-tier providers in priority order, falling back
 * cleanly when a provider lacks a key, is rate-limited, or rejects credits.
 */
export async function generateFreeTierImage(prompt, { env = process.env, fetchImpl = fetch } = {}) {
  const cleanPrompt = String(prompt || "").trim();
  if (!cleanPrompt) {
    return { ok: false, status: 400, error: "No prompt provided." };
  }

  const attempts = [
    () => generateWithCloudflare(cleanPrompt, env, fetchImpl),
    () => generateWithHuggingFace(cleanPrompt, env, fetchImpl),
    () => generateWithPollinations(cleanPrompt, env, fetchImpl),
  ];

  const failures = [];
  let rateLimitResult = null;
  for (const runProvider of attempts) {
    const res = await runProvider();
    if (res?.ok && res.dataUrl) {
      return {
        ok: true,
        image: res.dataUrl,
        provider: res.provider,
      };
    }
    if (res?.rateLimited) {
      rateLimitResult = res;
    } else if (res && !res.skipped && !res.creditExhausted && res.reason) {
      failures.push(res.reason);
    }
  }

  if (rateLimitResult) {
    return {
      ok: false,
      status: 429,
      retryAfterSec: rateLimitResult.retryAfterSec || 25,
      error: rateLimitResult.reason,
    };
  }

  return {
    ok: false,
    status: 502,
    error:
      failures.length > 0
        ? `Image generation temporarily unavailable (${failures.join("; ")}).`
        : "Free image credits are exhausted on Hugging Face and fallback providers are busy. Please wait 30s and retry.",
  };
}

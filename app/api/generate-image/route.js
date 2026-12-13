export const runtime = "nodejs";
export const maxDuration = 60;

import { getAuthenticatedUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { generateFreeTierImage } from "@/lib/image-providers";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const { allowed } = await checkRateLimit(
      `rl:gen-img:${authUser.email}`,
      15,
      60
    );
    if (!allowed) {
      return new Response(
        JSON.stringify({
          error: "Too many image generation requests. Please wait a minute.",
        }),
        {
          status: 429,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const { prompt } = await req.json();
    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return new Response(JSON.stringify({ error: "No prompt provided" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const result = await generateFreeTierImage(prompt.trim());
    if (!result.ok) {
      return new Response(
        JSON.stringify({
          error: result.error,
          retryAfterSec: result.retryAfterSec || null,
        }),
        {
          status: result.status || 502,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    return new Response(
      JSON.stringify({
        image: result.image,
        provider: result.provider,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (e) {
    console.error("IMAGE ROUTE ERROR:", e.message);
    return new Response(JSON.stringify({ error: e.message || "Server error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

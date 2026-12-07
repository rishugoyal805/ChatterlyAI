export const runtime = "nodejs";

import axios from "axios";
import { getAuthenticatedUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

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

    const HF_API_KEY = process.env.HF_API_KEY;

    const response = await axios.post(
      "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-dev",
      { inputs: prompt },
      {
        headers: {
          Authorization: `Bearer ${HF_API_KEY}`,
          "Content-Type": "application/json",
          Accept: "image/png",
        },
        responseType: "arraybuffer",
        validateStatus: () => true,
      }
    );

    if (response.status !== 200) {
      let text = "";
      try {
        text = Buffer.from(response.data).toString("utf8");
      } catch {}
      throw new Error(text || "HF error");
    }

    const base64 = Buffer.from(response.data).toString("base64");

    return new Response(
      JSON.stringify({ image: `data:image/png;base64,${base64}` }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (e) {
    console.error("HF ROUTE ERROR:", e.message);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getAgenticBackendUrl,
  getInternalSecretHeaders,
} from "@/lib/internal-auth";
import { ObjectId } from "mongodb";
import axios from "axios";

function buildDeterministicCatchup(docs) {
  const highlights = docs.slice(-5).map((d) => {
    const who = d.senderEmail === "AI" ? "ChatterlyAI" : String(d.senderEmail || "Member").split("@")[0];
    return `${who}: ${String(d.text || "").trim().slice(0, 110)}`;
  });
  return {
    bullets: highlights,
    decisions: [],
    openQuestions: docs
      .filter((d) => String(d.text || "").includes("?"))
      .slice(-3)
      .map((d) => String(d.text || "").trim().slice(0, 110)),
  };
}

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { allowed } = await checkRateLimit(`catchup:${user.email}`, 15, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many catch-up requests. Please wait a minute." },
        { status: 429 }
      );
    }

    const { roomId, count = 20 } = await req.json();
    if (!isValidObjectId(roomId)) {
      return NextResponse.json({ error: "Invalid roomId" }, { status: 400 });
    }

    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(roomId) });
    if (!chatbox) {
      return NextResponse.json({ error: "Chatbox not found" }, { status: 404 });
    }
    if (!isParticipant(chatbox, user.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const take = Math.min(Math.max(parseInt(count, 10) || 20, 5), 40);
    const ids = (chatbox.messages || [])
      .slice(-take)
      .map((id) => {
        try {
          return id instanceof ObjectId ? id : new ObjectId(String(id));
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    if (ids.length === 0) {
      return NextResponse.json({
        success: true,
        summary: { bullets: ["No recent messages to summarize."], decisions: [], openQuestions: [] },
        usedFallback: true,
      });
    }

    const docs = await db
      .collection("frnd_msg")
      .find({ _id: { $in: ids }, deleted: { $ne: true } })
      .sort({ timestamp: 1 })
      .toArray();

    const transcript = docs
      .map((d) => {
        const who = d.senderEmail === "AI" ? "ChatterlyAI" : String(d.senderEmail || "Member").split("@")[0];
        return `${who}: ${String(d.text || "").slice(0, 260)}`;
      })
      .join("\n");

    const agenticUrl = getAgenticBackendUrl();
    let parsedSummary = null;

    if (agenticUrl && transcript) {
      const prompt =
        "Summarize these chat messages strictly as a JSON object with keys " +
        '"bullets" (array of 2-4 concise summary strings), ' +
        '"decisions" (array of agreed points/plans), and ' +
        '"openQuestions" (array of unresolved questions). Reply ONLY with valid JSON.\n\n' +
        transcript;

      try {
        const res = await axios.post(
          `${agenticUrl}/chat`,
          { user_id: user.email, message: prompt },
          { timeout: 22000, headers: getInternalSecretHeaders() }
        );
        const raw = String(res?.data?.response || "");
        const start = raw.indexOf("{");
        const end = raw.lastIndexOf("}");
        if (start !== -1 && end > start) {
          const obj = JSON.parse(raw.slice(start, end + 1));
          if (Array.isArray(obj?.bullets)) {
            parsedSummary = {
              bullets: obj.bullets.slice(0, 5).map(String),
              decisions: Array.isArray(obj.decisions) ? obj.decisions.slice(0, 4).map(String) : [],
              openQuestions: Array.isArray(obj.openQuestions)
                ? obj.openQuestions.slice(0, 4).map(String)
                : [],
            };
          }
        }
      } catch {
        // Fallback cleanly below
      }
    }

    return NextResponse.json({
      success: true,
      summary: parsedSummary || buildDeterministicCatchup(docs),
      messageCount: docs.length,
      usedFallback: !parsedSummary,
    });
  } catch (error) {
    console.error("Chat catchup error:", error);
    return NextResponse.json({ error: "Failed to summarize chat" }, { status: 500 });
  }
}

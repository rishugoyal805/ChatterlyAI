import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isChatOwner, isValidObjectId } from "@/lib/auth";
import {
  getAgenticBackendUrl,
  getInternalSecretHeaders,
} from "@/lib/internal-auth";
import { ObjectId } from "mongodb";
import axios from "axios";

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const scores = await db
      .collection("interview_scores")
      .find({ userEmail: user.email })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray();

    return NextResponse.json({
      success: true,
      scores: scores.map((s) => ({
        id: s._id.toString(),
        topic: s.topic,
        clarity: s.clarity,
        technicalDepth: s.technicalDepth,
        overall: s.overall,
        feedback: s.feedback,
        createdAt: s.createdAt,
      })),
    });
  } catch (error) {
    console.error("Interview scores GET error:", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { convoId, topic = "General Interview", transcript = "" } = await req.json();
    if (isValidObjectId(convoId)) {
      const chat = await db
        .collection("chats")
        .findOne({ convoId: new ObjectId(convoId) });
      if (chat && !isChatOwner(chat, user._id)) {
        return NextResponse.json({ message: "Forbidden" }, { status: 403 });
      }
    }

    let rubric = {
      clarity: 7,
      technicalDepth: 7,
      overall: 7,
      feedback: "Good structure. Practice adding concrete examples and edge cases.",
    };

    const agenticUrl = getAgenticBackendUrl();
    if (agenticUrl && String(transcript).trim()) {
      const prompt =
        'Evaluate this mock interview transcript and reply ONLY with a valid JSON object: {"clarity": 1-10, "technicalDepth": 1-10, "overall": 1-10, "feedback": "2 sentence actionable feedback"}.\n\n' +
        String(transcript).slice(0, 4000);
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
          const parsed = JSON.parse(raw.slice(start, end + 1));
          const clamp = (v) => Math.min(10, Math.max(1, Math.round(Number(v) || 7)));
          rubric = {
            clarity: clamp(parsed.clarity),
            technicalDepth: clamp(parsed.technicalDepth),
            overall: clamp(parsed.overall),
            feedback: String(parsed.feedback || rubric.feedback).slice(0, 400),
          };
        }
      } catch {
        // Fallback rubric used safely
      }
    }

    const doc = {
      userEmail: user.email,
      convoId: isValidObjectId(convoId) ? convoId : null,
      topic: String(topic || "General Interview").slice(0, 80),
      ...rubric,
      createdAt: new Date(),
    };

    const insertRes = await db.collection("interview_scores").insertOne(doc);
    return NextResponse.json({
      success: true,
      score: { id: insertRes.insertedId.toString(), ...doc },
    });
  } catch (error) {
    console.error("Interview scores POST error:", error);
    return NextResponse.json({ message: "Failed to score interview" }, { status: 500 });
  }
}

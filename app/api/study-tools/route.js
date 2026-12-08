import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isChatOwner, isValidObjectId } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getAgenticBackendUrl,
  getInternalSecretHeaders,
} from "@/lib/internal-auth";
import { ObjectId } from "mongodb";
import axios from "axios";

function extractJsonArray(rawText) {
  if (!rawText || typeof rawText !== "string") return null;
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : rawText;
  const start = candidate.indexOf("[");
  const end = candidate.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function buildFallbackStudyItems(pairs, mode) {
  const usable = pairs.slice(0, 6);
  if (mode === "flashcards") {
    return usable.map((pair, idx) => ({
      front: pair.question || `Key Concept #${idx + 1}`,
      back: pair.answer || "Review this topic from your conversation.",
    }));
  }

  return usable.map((pair, idx) => {
    const correct = (pair.answer || "Key concept explained in chat").slice(0, 110);
    const distractors = [
      "Unrelated concept not discussed in this thread",
      "An approach that contradicts the explanation above",
      "None of the concepts covered in this conversation",
    ];
    const options = [correct, ...distractors];
    const rotate = idx % options.length;
    const rotated = [...options.slice(rotate), ...options.slice(0, rotate)];
    const answerIndex = rotated.indexOf(correct);

    return {
      question: `Based on your doubt: "${(pair.question || "Topic").slice(0, 90)}" — which takeaway is accurate?`,
      options: rotated,
      answerIndex,
      explanation: correct,
    };
  });
}

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { allowed } = await checkRateLimit(`study-tools:${user.email}`, 15, 60);
    if (!allowed) {
      return NextResponse.json(
        { message: "Too many study tool requests. Please wait a minute." },
        { status: 429 }
      );
    }

    const { convoId, mode } = await req.json();
    if (!isValidObjectId(convoId) || !["quiz", "flashcards"].includes(mode)) {
      return NextResponse.json(
        { message: "Invalid convoId or mode" },
        { status: 400 }
      );
    }

    const convoObjId = new ObjectId(convoId);
    const [chat, conversation] = await Promise.all([
      db.collection("chats").findOne({ convoId: convoObjId }),
      db.collection("conversations").findOne({ _id: convoObjId }),
    ]);

    if (!chat) {
      return NextResponse.json({ message: "Chat not found" }, { status: 404 });
    }

    if (!isChatOwner(chat, user._id)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const rawPairs = Array.isArray(conversation?.messages)
      ? conversation.messages
      : [];

    const msgIds = rawPairs
      .flatMap((pair) => [pair.userMessageId, pair.aiResponseId])
      .filter((id) => isValidObjectId(String(id)))
      .map((id) => new ObjectId(String(id)));

    if (msgIds.length === 0) {
      return NextResponse.json(
        { message: "Ask a question in this chat first before generating study tools." },
        { status: 400 }
      );
    }

    const docs = await db
      .collection("messages")
      .find({ _id: { $in: msgIds } })
      .toArray();
    const docMap = new Map(docs.map((d) => [d._id.toString(), d]));

    const pairs = rawPairs
      .map((pair) => {
        const u = docMap.get(String(pair.userMessageId));
        const a = docMap.get(String(pair.aiResponseId));
        return {
          question: u?.text || "",
          answer: a?.text || "",
        };
      })
      .filter((p) => p.question || p.answer);

    const transcript = pairs
      .slice(-8)
      .map((p, i) => `Q${i + 1}: ${p.question.slice(0, 300)}\nA${i + 1}: ${p.answer.slice(0, 600)}`)
      .join("\n\n");

    const prompt =
      mode === "flashcards"
        ? `Create 5 concise study flashcards from this conversation. Reply ONLY with a valid JSON array of objects with keys "front" and "back". No markdown prose outside JSON.\n\n${transcript}`
        : `Create a 5-question multiple-choice quiz from this conversation. Reply ONLY with a valid JSON array of objects with keys "question" (string), "options" (array of 4 short strings), "answerIndex" (0-3 integer), and "explanation" (short string). No markdown prose outside JSON.\n\n${transcript}`;

    let items = null;
    try {
      const backendUrl = getAgenticBackendUrl();
      if (backendUrl) {
        const headers = getInternalSecretHeaders();
        let aiRes;
        try {
          // Prefer dedicated structured-JSON endpoint (skips chat memory & routing)
          aiRes = await axios.post(
            `${backendUrl}/study-tools`,
            { mode, transcript },
            { timeout: 25000, headers }
          );
        } catch (err) {
          const status = err?.response?.status;
          if (status === 404 || status === 405) {
            aiRes = await axios.post(
              `${backendUrl}/chat`,
              { user_id: user.email, message: prompt },
              { timeout: 25000, headers }
            );
          } else {
            throw err;
          }
        }
        const rawItems = Array.isArray(aiRes?.data?.items)
          ? aiRes.data.items
          : extractJsonArray(aiRes?.data?.response);
        const parsed = rawItems;
        if (parsed && parsed.length > 0) {
          if (mode === "flashcards") {
            const valid = parsed
              .filter((x) => x?.front && x?.back)
              .map((x) => ({
                front: String(x.front),
                back: String(x.back),
              }));
            if (valid.length > 0) items = valid;
          } else {
            const valid = parsed
              .filter(
                (x) =>
                  x?.question &&
                  Array.isArray(x.options) &&
                  x.options.length >= 2 &&
                  Number.isInteger(x.answerIndex)
              )
              .map((x) => ({
                question: String(x.question),
                options: x.options.slice(0, 4).map(String),
                answerIndex: Math.min(
                  Math.max(0, x.answerIndex),
                  Math.min(4, x.options.length) - 1
                ),
                explanation: String(x.explanation || ""),
              }));
            if (valid.length > 0) items = valid;
          }
        }
      }
    } catch {
      // Fall back cleanly below if AI endpoint is slow/unavailable or non-JSON
    }

    const usedFallback = !items;
    if (!items) {
      items = buildFallbackStudyItems(pairs, mode);
    }

    return NextResponse.json({ success: true, mode, items, usedFallback });
  } catch (error) {
    console.error("Study tools error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

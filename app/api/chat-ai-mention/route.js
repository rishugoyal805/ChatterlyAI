import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { ObjectId } from "mongodb";
import axios from "axios";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { allowed } = await checkRateLimit(
      `chat-ai-mention:${authUser.email}`,
      20,
      60
    );
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many @AI requests. Please wait a minute before trying again." },
        { status: 429 }
      );
    }

    const {
      roomId,
      prompt,
      replyTo = null,
      replaceMessageId = null,
    } = await req.json();

    if (
      !isValidObjectId(roomId) ||
      !prompt ||
      typeof prompt !== "string" ||
      !prompt.trim()
    ) {
      return NextResponse.json(
        { error: "Missing or invalid roomId/prompt" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(roomId) });

    if (!chatbox) {
      return NextResponse.json({ error: "Chatbox not found" }, { status: 404 });
    }

    if (!isParticipant(chatbox, authUser.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const agenticUrl = process.env.NEXT_PUBLIC_AGENTIC_BACKEND_URL;
    if (!agenticUrl) {
      return NextResponse.json(
        { error: "Agentic backend URL not configured" },
        { status: 500 }
      );
    }

    const endpoint = `${agenticUrl.replace(/\/+$/, "")}/chat`;
    const payload = {
      user_id: authUser.email,
      message: prompt.trim(),
    };

    let aiRes;
    try {
      aiRes = await axios.post(endpoint, payload, { timeout: 28000 });
    } catch (err) {
      if (err?.code === "ECONNRESET") {
        await new Promise((r) => setTimeout(r, 1500));
        aiRes = await axios.post(endpoint, payload, { timeout: 28000 });
      } else {
        throw err;
      }
    }

    const aiText =
      aiRes?.data?.response ||
      aiRes?.data?.answer ||
      aiRes?.data?.message ||
      "Unexpected response format.";

    const sanitizedReply =
      replyTo && typeof replyTo === "object" && replyTo.text
        ? {
            messageId: replyTo.messageId ? String(replyTo.messageId) : null,
            senderName: String(replyTo.senderName || "User"),
            text: String(replyTo.text).slice(0, 180),
          }
        : null;

    if (replaceMessageId && isValidObjectId(String(replaceMessageId))) {
      const replaceObjId = new ObjectId(String(replaceMessageId));
      const inChatbox = (chatbox.messages || []).some(
        (mId) => mId?.toString() === replaceObjId.toString()
      );
      if (inChatbox) {
        const existingAiMsg = await db.collection("frnd_msg").findOne({
          _id: replaceObjId,
          $or: [{ isAI: true }, { senderEmail: "AI" }],
        });

        if (existingAiMsg) {
          const updatedFields = {
            text: aiText,
            timestamp: new Date(),
            ...(sanitizedReply ? { replyTo: sanitizedReply } : {}),
          };
          await db
            .collection("frnd_msg")
            .updateOne({ _id: replaceObjId }, { $set: updatedFields });
          await db
            .collection("chatboxes")
            .updateOne(
              { _id: new ObjectId(roomId) },
              { $set: { lastModified: new Date() } }
            );

          return NextResponse.json({
            success: true,
            replaced: true,
            message: {
              ...existingAiMsg,
              ...updatedFields,
              _id: existingAiMsg._id.toString(),
            },
          });
        }
      }
    }

    const messageDoc = {
      _id: new ObjectId(),
      senderEmail: "AI",
      isAI: true,
      requestedBy: authUser.email,
      text: aiText,
      timestamp: new Date(),
      readBy: [authUser.email],
      ...(sanitizedReply ? { replyTo: sanitizedReply } : {}),
    };

    await db.collection("frnd_msg").insertOne(messageDoc);

    await db.collection("chatboxes").updateOne(
      { _id: new ObjectId(roomId) },
      {
        $push: { messages: messageDoc._id },
        $set: { lastModified: new Date() },
      }
    );

    return NextResponse.json({
      success: true,
      replaced: false,
      message: {
        ...messageDoc,
        _id: messageDoc._id.toString(),
      },
    });
  } catch (error) {
    console.error(
      "Chat AI mention error:",
      error?.response?.data || error?.message || error
    );
    return NextResponse.json(
      { error: "Failed to get AI response" },
      { status: 500 }
    );
  }
}

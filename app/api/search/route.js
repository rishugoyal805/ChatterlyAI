import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { ObjectId } from "mongodb";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSnippet(text, query) {
  if (!text) return "";
  const lower = text.toLowerCase();
  const idx = lower.indexOf(query.toLowerCase());
  if (idx === -1) return text.slice(0, 110);
  const start = Math.max(0, idx - 35);
  const end = Math.min(text.length, idx + query.length + 75);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();

    if (q.length < 2) {
      return NextResponse.json({ aiResults: [], friendResults: [] });
    }

    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { allowed } = await checkRateLimit(`search:${user.email}`, 30, 60);
    if (!allowed) {
      return NextResponse.json(
        { message: "Too many search requests. Please slow down." },
        { status: 429 }
      );
    }

    const regex = new RegExp(escapeRegex(q), "i");

    // 1. Search AI messages owned by user
    const aiResults = [];
    const chatIds = Array.isArray(user.chats_arr)
      ? user.chats_arr.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id))
      : [];

    if (chatIds.length > 0) {
      const chats = await db
        .collection("chats")
        .find({ _id: { $in: chatIds } })
        .project({ name: 1, convoId: 1 })
        .toArray();

      const convoIds = chats.map((c) => c.convoId).filter(Boolean);
      const chatByConvoId = new Map(
        chats.filter((c) => c.convoId).map((c) => [c.convoId.toString(), c])
      );

      if (convoIds.length > 0) {
        const convos = await db
          .collection("conversations")
          .find({ _id: { $in: convoIds } })
          .toArray();

        const msgToConvo = new Map();
        const msgObjectIds = [];

        for (const convo of convos) {
          for (const pair of convo.messages || []) {
            if (pair.userMessageId) {
              msgToConvo.set(pair.userMessageId.toString(), convo._id.toString());
              msgObjectIds.push(new ObjectId(pair.userMessageId));
            }
            if (pair.aiResponseId) {
              msgToConvo.set(pair.aiResponseId.toString(), convo._id.toString());
              msgObjectIds.push(new ObjectId(pair.aiResponseId));
            }
          }
        }

        if (msgObjectIds.length > 0) {
          const matchedAiMsgs = await db
            .collection("messages")
            .find({ _id: { $in: msgObjectIds }, text: regex })
            .sort({ timestamp: -1 })
            .limit(20)
            .toArray();

          for (const msg of matchedAiMsgs) {
            const cId = msgToConvo.get(msg._id.toString());
            const chat = cId ? chatByConvoId.get(cId) : null;
            if (chat) {
              aiResults.push({
                type: "ai",
                messageId: msg._id.toString(),
                convoId: cId,
                chatName: chat.name || "Untitled Chat",
                role: msg.role,
                snippet: buildSnippet(msg.text, q),
                timestamp: msg.timestamp,
              });
            }
          }
        }
      }
    }

    // 2. Search friend messages in chatboxes where user participates
    const friendResults = [];
    const frndNameByChatbox = new Map();
    if (Array.isArray(user.frnd_arr)) {
      for (const f of user.frnd_arr) {
        if (f?.chatbox_id) {
          frndNameByChatbox.set(f.chatbox_id.toString(), f.name || f.email || "Friend");
        }
      }
    }

    const chatboxes = await db
      .collection("chatboxes")
      .find({ participants: user.email })
      .toArray();

    const msgToChatbox = new Map();
    const frndMsgIds = [];

    for (const cb of chatboxes) {
      for (const mId of cb.messages || []) {
        if (mId && ObjectId.isValid(mId.toString())) {
          msgToChatbox.set(mId.toString(), cb);
          frndMsgIds.push(new ObjectId(mId.toString()));
        }
      }
    }

    if (frndMsgIds.length > 0) {
      const matchedFrndMsgs = await db
        .collection("frnd_msg")
        .find({ _id: { $in: frndMsgIds }, text: regex })
        .sort({ timestamp: -1 })
        .limit(20)
        .toArray();

      for (const msg of matchedFrndMsgs) {
        const cb = msgToChatbox.get(msg._id.toString());
        if (cb) {
          const otherEmail = cb.participants.find((p) => p !== user.email) || "";
          friendResults.push({
            type: "friend",
            messageId: msg._id.toString(),
            chatboxId: cb._id.toString(),
            friendName: frndNameByChatbox.get(cb._id.toString()) || otherEmail || "Friend",
            senderEmail: msg.senderEmail,
            snippet: buildSnippet(msg.text, q),
            timestamp: msg.timestamp,
          });
        }
      }
    }

    return NextResponse.json({ aiResults, friendResults });
  } catch (error) {
    console.error("Search messages error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

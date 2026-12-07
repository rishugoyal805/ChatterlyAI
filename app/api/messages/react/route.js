import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import {
  getAuthenticatedDbUser,
  isChatOwner,
  isParticipant,
  isValidObjectId,
} from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { target, messageId, contextId, emoji } = await req.json();
    if (
      !["friend", "ai"].includes(target) ||
      !isValidObjectId(messageId) ||
      !isValidObjectId(contextId) ||
      !emoji ||
      typeof emoji !== "string" ||
      emoji.length > 16
    ) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    if (target === "friend") {
      const chatbox = await db
        .collection("chatboxes")
        .findOne({ _id: new ObjectId(contextId) });
      if (!chatbox || !isParticipant(chatbox, user.email)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else {
      const chat = await db
        .collection("chats")
        .findOne({ convoId: new ObjectId(contextId) });
      if (chat && !isChatOwner(chat, user._id)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const collectionName = target === "friend" ? "frnd_msg" : "messages";
    const msgObjId = new ObjectId(messageId);
    const msg = await db.collection(collectionName).findOne({ _id: msgObjId });

    if (!msg) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const existingReactions = Array.isArray(msg.reactions) ? [...msg.reactions] : [];
    const idx = existingReactions.findIndex((r) => r.emoji === emoji);

    if (idx === -1) {
      existingReactions.push({ emoji, users: [user.email] });
    } else {
      const users = Array.isArray(existingReactions[idx].users)
        ? [...existingReactions[idx].users]
        : [];
      const userIdx = users.indexOf(user.email);
      if (userIdx === -1) {
        users.push(user.email);
      } else {
        users.splice(userIdx, 1);
      }
      if (users.length === 0) {
        existingReactions.splice(idx, 1);
      } else {
        existingReactions[idx] = { emoji, users };
      }
    }

    await db
      .collection(collectionName)
      .updateOne({ _id: msgObjId }, { $set: { reactions: existingReactions } });

    return NextResponse.json({ success: true, reactions: existingReactions });
  } catch (error) {
    console.error("Message react error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

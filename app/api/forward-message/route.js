import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { checkDirectChatBlockState } from "@/lib/block-utils";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { text, targetChatboxId, forwardedFrom = null } = await req.json();

    if (
      !isValidObjectId(targetChatboxId) ||
      !text ||
      typeof text !== "string" ||
      !text.trim()
    ) {
      return NextResponse.json(
        { error: "Missing or invalid message/target chat" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const chatboxObjId = new ObjectId(targetChatboxId);
    const chatbox = await db.collection("chatboxes").findOne({ _id: chatboxObjId });

    if (!chatbox) {
      return NextResponse.json({ error: "Target chat not found" }, { status: 404 });
    }

    if (!isParticipant(chatbox, authUser.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const blockState = await checkDirectChatBlockState(db, chatbox, authUser.email);
    if (blockState.isBlocked) {
      return NextResponse.json(
        { error: "Cannot forward messages into a blocked conversation." },
        { status: 403 }
      );
    }

    const now = new Date();
    const msgDoc = {
      _id: new ObjectId(),
      senderEmail: authUser.email,
      text: text.trim(),
      timestamp: now,
      readBy: [authUser.email],
      forwarded: true,
      forwardedFrom:
        typeof forwardedFrom === "string" && forwardedFrom.trim()
          ? forwardedFrom.trim().slice(0, 80)
          : null,
    };

    await db.collection("frnd_msg").insertOne(msgDoc);
    await db.collection("chatboxes").updateOne(
      { _id: chatboxObjId },
      {
        $push: { messages: msgDoc._id },
        $set: { lastModified: now },
      }
    );

    return NextResponse.json({
      success: true,
      message: {
        ...msgDoc,
        _id: msgDoc._id.toString(),
        roomId: targetChatboxId,
        chatboxId: targetChatboxId,
      },
    });
  } catch (error) {
    console.error("Forward message error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

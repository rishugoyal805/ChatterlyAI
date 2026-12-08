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

    const { senderEmail, roomId, text, replyTo = null } = await req.json();

    if (
      !isValidObjectId(roomId) ||
      !text ||
      typeof text !== "string" ||
      !text.trim()
    ) {
      return NextResponse.json(
        { error: "Missing or invalid fields" },
        { status: 400 }
      );
    }

    if (senderEmail && senderEmail !== authUser.email) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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

    const blockState = await checkDirectChatBlockState(
      db,
      chatbox,
      authUser.email
    );
    if (blockState.isBlocked) {
      return NextResponse.json(
        {
          error: blockState.blockedByMe
            ? "You have blocked this user. Unblock to send messages."
            : "You cannot send messages to this user.",
          blocked: true,
          blockedByMe: blockState.blockedByMe,
          blockedByOther: blockState.blockedByOther,
        },
        { status: 403 }
      );
    }

    const message = {
      _id: new ObjectId(),
      senderEmail: authUser.email,
      text,
      timestamp: new Date(),
      readBy: [authUser.email],
      ...(replyTo && typeof replyTo === "object" && replyTo.text
        ? {
            replyTo: {
              messageId: replyTo.messageId ? String(replyTo.messageId) : null,
              senderName: String(replyTo.senderName || "User"),
              text: String(replyTo.text).slice(0, 180),
            },
          }
        : {}),
    };

    await db.collection("frnd_msg").insertOne(message);

    await db.collection("chatboxes").updateOne(
      { _id: new ObjectId(roomId) },
      {
        $push: { messages: message._id },
        $set: { lastModified: new Date() },
      }
    );

    return NextResponse.json({
      success: true,
      messageId: message._id,
    });
  } catch (error) {
    console.error("Error sending message:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

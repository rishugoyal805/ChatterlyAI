import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { messageId, chatboxId } = await req.json();
    if (!isValidObjectId(messageId) || !isValidObjectId(chatboxId)) {
      return NextResponse.json(
        { success: false, error: "Missing or invalid fields" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatboxId) });

    if (!chatbox) {
      return NextResponse.json(
        { success: false, error: "Chatbox not found" },
        { status: 404 }
      );
    }

    if (!isParticipant(chatbox, authUser.email)) {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const message = await db
      .collection("frnd_msg")
      .findOne({ _id: new ObjectId(messageId) });

    const isAiMessage = Boolean(message?.isAI || message?.senderEmail === "AI");
    const isOwnMessage =
      message?.senderEmail?.toLowerCase() === authUser.email?.toLowerCase();

    if (message && !isOwnMessage && !isAiMessage) {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    await db
      .collection("frnd_msg")
      .deleteOne({ _id: new ObjectId(messageId) });

    await db
      .collection("chatboxes")
      .updateOne(
        { _id: new ObjectId(chatboxId) },
        { $pull: { messages: new ObjectId(messageId) } }
      );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete message failed:", error);
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { chatboxId, messageId } = await req.json();
    if (!isValidObjectId(chatboxId)) {
      return NextResponse.json(
        { success: false, message: "Invalid chatboxId" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const chatboxObjId = new ObjectId(chatboxId);
    const chatbox = await db.collection("chatboxes").findOne({ _id: chatboxObjId });

    if (!chatbox) {
      return NextResponse.json(
        { success: false, message: "Chat not found" },
        { status: 404 }
      );
    }

    if (!isParticipant(chatbox, authUser.email)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    if (!messageId) {
      await db.collection("chatboxes").updateOne(
        { _id: chatboxObjId },
        { $unset: { pinnedMessage: "" } }
      );
      return NextResponse.json({ success: true, pinnedMessage: null });
    }

    if (!isValidObjectId(String(messageId))) {
      return NextResponse.json(
        { success: false, message: "Invalid messageId" },
        { status: 400 }
      );
    }

    const msgDoc = await db
      .collection("frnd_msg")
      .findOne({ _id: new ObjectId(String(messageId)) });
    if (!msgDoc) {
      return NextResponse.json(
        { success: false, message: "Message not found" },
        { status: 404 }
      );
    }

    const pinnedMessage = {
      messageId: msgDoc._id.toString(),
      senderEmail: msgDoc.senderEmail,
      text: String(msgDoc.text || "").slice(0, 180),
      pinnedBy: authUser.email,
      pinnedAt: new Date(),
    };

    await db.collection("chatboxes").updateOne(
      { _id: chatboxObjId },
      { $set: { pinnedMessage } }
    );

    return NextResponse.json({ success: true, pinnedMessage });
  } catch (error) {
    console.error("Pin chat message error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

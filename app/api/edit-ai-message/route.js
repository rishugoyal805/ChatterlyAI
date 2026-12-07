import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import {
  getAuthenticatedDbUser,
  isChatOwner,
  isValidObjectId,
} from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const { messageId, convoId } = await req.json();

    if (!isValidObjectId(messageId) || !isValidObjectId(convoId)) {
      return NextResponse.json(
        { success: false, message: "Invalid input" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const currentUser = await getAuthenticatedDbUser(db, req);
    if (!currentUser) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const chatDoc = await db
      .collection("chats")
      .findOne({ convoId: new ObjectId(convoId) });
    if (chatDoc && !isChatOwner(chatDoc, currentUser._id)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const conversation = await db
      .collection("conversations")
      .findOne({ _id: new ObjectId(convoId) });
    if (!conversation) {
      return NextResponse.json(
        { success: false, message: "Conversation not found" },
        { status: 404 }
      );
    }

    const index = conversation.messages.findIndex(
      (pair) => pair.userMessageId?.toString() === messageId
    );

    if (index === -1) {
      return NextResponse.json(
        { success: false, message: "Message not found in conversation" },
        { status: 404 }
      );
    }

    const pairsToDelete = conversation.messages.slice(index);
    const idsToDelete = pairsToDelete
      .flatMap((pair) => [pair.userMessageId, pair.aiResponseId])
      .filter(Boolean);

    await db.collection("messages").deleteMany({
      _id: { $in: idsToDelete },
    });

    await db
      .collection("conversations")
      .updateOne(
        { _id: new ObjectId(convoId) },
        { $set: { messages: conversation.messages.slice(0, index) } }
      );

    return NextResponse.json({
      success: true,
      deletedCount: idsToDelete.length,
      message: "Deleted selected and subsequent messages.",
      updatedMessages: conversation.messages.slice(0, index),
    });
  } catch (error) {
    console.error("Error editing AI message:", error);
    return NextResponse.json(
      { success: false, message: "Server error" },
      { status: 500 }
    );
  }
}

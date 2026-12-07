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
    const { convoId, index } = await req.json();

    if (!isValidObjectId(convoId) || typeof index !== "number") {
      return NextResponse.json(
        { success: false, message: "Invalid convoId or index" },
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

    const convo = await db
      .collection("conversations")
      .findOne({ _id: new ObjectId(convoId) });

    if (!convo) {
      return NextResponse.json(
        { success: false, message: "Conversation not found" },
        { status: 404 }
      );
    }

    const messagesArray = convo.messages || [];

    if (index < 0 || index >= messagesArray.length) {
      return NextResponse.json(
        { success: false, message: "Invalid index" },
        { status: 400 }
      );
    }

    const messagesToDelete = messagesArray.slice(index + 1);

    if (messagesToDelete.length === 0) {
      return NextResponse.json({
        success: true,
        message: "No messages to delete below this index",
      });
    }

    const messageIdsToDelete = messagesToDelete
      .flatMap((pair) => [pair.userMessageId, pair.aiResponseId])
      .filter(Boolean);

    await db.collection("conversations").updateOne(
      { _id: new ObjectId(convoId) },
      {
        $set: {
          messages: messagesArray.slice(0, index + 1),
        },
      }
    );

    await db.collection("messages").deleteMany({
      _id: { $in: messageIdsToDelete },
    });

    return NextResponse.json({
      success: true,
      message: "Deleted all messages below index successfully",
      deletedCount: messageIdsToDelete.length,
    });
  } catch (error) {
    console.error("Error deleting messages below index:", error);
    return NextResponse.json(
      { success: false, message: "Server error" },
      { status: 500 }
    );
  }
}

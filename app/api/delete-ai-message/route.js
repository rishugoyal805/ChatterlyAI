import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import {
  getAuthenticatedDbUser,
  isChatOwner,
  isValidObjectId,
} from "@/lib/auth";
import {
  getAiSocketHttpBase,
  getInternalSecretHeaders,
} from "@/lib/internal-auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const { messageId, convoId } = await req.json();

    if (!isValidObjectId(messageId) || !isValidObjectId(convoId)) {
      return NextResponse.json(
        { success: false, message: "Invalid messageId or convoId" },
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

    const matchedPair = convo.messages?.find(
      (pair) =>
        pair.userMessageId?.toString() === messageId ||
        pair.aiResponseId?.toString() === messageId
    );

    if (!matchedPair) {
      return NextResponse.json(
        { success: false, message: "Message pair not found in conversation" },
        { status: 404 }
      );
    }

    const userMsgId = matchedPair.userMessageId;
    const aiMsgId = matchedPair.aiResponseId;

    await db.collection("conversations").updateOne(
      { _id: new ObjectId(convoId) },
      {
        $pull: {
          messages: {
            userMessageId: userMsgId,
            aiResponseId: aiMsgId,
          },
        },
      }
    );

    await db.collection("messages").deleteMany({
      _id: { $in: [userMsgId, aiMsgId].filter(Boolean) },
    });

    const aiSocketUrl = getAiSocketHttpBase();

    try {
      await fetch(`${aiSocketUrl}/emit-delete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getInternalSecretHeaders(),
        },
        body: JSON.stringify({ roomId: convoId, messageId }),
      });
    } catch (socketErr) {
      console.error("Socket delete notify failed:", socketErr.message);
    }

    return NextResponse.json({
      success: true,
      message: "Messages deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting AI message pair:", error);
    return NextResponse.json(
      { success: false, message: "Server error" },
      { status: 500 }
    );
  }
}

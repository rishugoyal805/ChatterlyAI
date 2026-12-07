import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import {
  getAuthenticatedDbUser,
  isChatOwner,
  isValidObjectId,
} from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const convoId = searchParams.get("convoId");

    if (!isValidObjectId(convoId)) {
      return NextResponse.json(
        { error: "Invalid or missing convoId" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const currentUser = await getAuthenticatedDbUser(db, req);
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const chatDoc = await db
      .collection("chats")
      .findOne({ convoId: new ObjectId(convoId) });
    if (chatDoc && !isChatOwner(chatDoc, currentUser._id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const conversation = await db.collection("conversations").findOne({
      _id: new ObjectId(convoId),
    });

    if (!conversation || !conversation.messages?.length) {
      return NextResponse.json({ messages: [] }, { status: 200 });
    }

    const messages = await Promise.all(
      conversation.messages.map(async ({ userMessageId, aiResponseId }) => {
        const userMsg = userMessageId
          ? await db
              .collection("messages")
              .findOne({ _id: new ObjectId(userMessageId) })
          : null;
        const aiMsg = aiResponseId
          ? await db
              .collection("messages")
              .findOne({ _id: new ObjectId(aiResponseId) })
          : null;
        return {
          user: {
            id: userMsg?._id?.toString() || null,
            text: userMsg?.text || "[Missing User Message]",
            senderName: userMsg?.senderName || "User",
            isImg: userMsg?.isImg ?? false,
            imageUrl: userMsg?.imageUrl ?? null,
          },
          ai: {
            id: aiMsg?._id?.toString() || null,
            text: aiMsg?.text || "[Missing AI Response]",
            isImg: aiMsg?.isImg ?? false,
            imageUrl: aiMsg?.imageUrl ?? null,
          },
        };
      })
    );

    return NextResponse.json({ messages }, { status: 200 });
  } catch (error) {
    console.error("Error fetching conversation:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

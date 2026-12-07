import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { connectToDatabase } from "@/lib/mongodb";
import {
  getAuthenticatedDbUser,
  isChatOwner,
  isValidObjectId,
} from "@/lib/auth";

export async function POST(req) {
  try {
    const { chatId, convoId } = await req.json();
    if (!isValidObjectId(chatId) || !isValidObjectId(convoId)) {
      return NextResponse.json({ error: "Invalid fields" }, { status: 400 });
    }

    const { db } = await connectToDatabase();
    const currentUser = await getAuthenticatedDbUser(db, req);
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentUserId = currentUser._id;
    const chat = await db
      .collection("chats")
      .findOne({ _id: new ObjectId(chatId) });

    if (!chat) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }

    if (!isChatOwner(chat, currentUserId)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updatedOwners = chat.owners.filter(
      (owner) => owner.toString() !== currentUserId.toString()
    );

    if (updatedOwners.length === 0) {
      const convo = await db
        .collection("conversations")
        .findOne({ _id: new ObjectId(convoId) });
      if (convo?.messages?.length > 0) {
        const messageIds = convo.messages.flatMap((msg) => [
          msg.userMessageId,
          msg.aiResponseId,
        ]);
        await db
          .collection("messages")
          .deleteMany({ _id: { $in: messageIds.filter(Boolean) } });
      }
      await db
        .collection("conversations")
        .deleteOne({ _id: new ObjectId(convoId) });
      await db.collection("chats").deleteOne({ _id: new ObjectId(chatId) });
    } else {
      await db
        .collection("chats")
        .updateOne(
          { _id: new ObjectId(chatId) },
          { $set: { owners: updatedOwners } }
        );
    }

    await db
      .collection("users")
      .updateOne(
        { _id: currentUserId },
        { $pull: { chats_arr: new ObjectId(chatId) } }
      );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete chat error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

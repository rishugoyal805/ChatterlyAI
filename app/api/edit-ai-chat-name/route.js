import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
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
import axios from "axios";

export async function POST(req) {
  try {
    const { chatId, newName } = await req.json();
    if (!isValidObjectId(chatId) || !newName || typeof newName !== "string" || !newName.trim()) {
      return NextResponse.json(
        { error: "Missing or invalid fields" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const currentUser = await getAuthenticatedDbUser(db, req);
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const chat = await db
      .collection("chats")
      .findOne({ _id: new ObjectId(chatId) });
    if (!chat) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }
    if (!isChatOwner(chat, currentUser._id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await db
      .collection("chats")
      .updateOne(
        { _id: new ObjectId(chatId) },
        { $set: { name: newName.trim() } }
      );

    const aiSocketUrl = getAiSocketHttpBase();

    try {
      await axios.post(
        `${aiSocketUrl}/emit-chat-rename`,
        {
          chatId,
          convoId: chat.convoId ? chat.convoId.toString() : undefined,
          newName: newName.trim(),
        },
        { headers: getInternalSecretHeaders() }
      );
    } catch (socketErr) {
      console.error("Socket rename notify failed:", socketErr.message);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Edit chat name error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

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
    const { chatId, pin } = await req.json();
    if (!isValidObjectId(chatId)) {
      return NextResponse.json(
        { error: "Missing or invalid chatId" },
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

    const priority = pin ? "high" : "normal";
    await db
      .collection("chats")
      .updateOne(
        { _id: new ObjectId(chatId) },
        { $set: { priority } }
      );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Pin chat error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

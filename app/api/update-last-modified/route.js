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
    const { convoId } = await req.json();
    if (!isValidObjectId(convoId)) {
      return NextResponse.json(
        { error: "Missing or invalid convoId" },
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
      .findOne({ convoId: new ObjectId(convoId) });
    if (chat && !isChatOwner(chat, currentUser._id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await db
      .collection("chats")
      .updateOne(
        { convoId: new ObjectId(convoId) },
        { $set: { lastModified: new Date() } }
      );

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Error updating lastModified:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

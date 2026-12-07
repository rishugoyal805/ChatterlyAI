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
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { convoId, isPublic } = await req.json();
    if (!isValidObjectId(convoId)) {
      return NextResponse.json({ error: "Invalid convoId" }, { status: 400 });
    }

    const chat = await db
      .collection("chats")
      .findOne({ convoId: new ObjectId(convoId) });

    if (!chat) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }

    if (!isChatOwner(chat, user._id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const nextPublic =
      typeof isPublic === "boolean" ? isPublic : !Boolean(chat.isPublic);

    await db
      .collection("chats")
      .updateOne({ _id: chat._id }, { $set: { isPublic: nextPublic } });

    return NextResponse.json({
      success: true,
      isPublic: nextPublic,
      sharePath: `/share/${convoId}`,
    });
  } catch (error) {
    console.error("Toggle public share error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

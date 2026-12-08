import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isChatOwner, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { chatId, tags } = await req.json();
    if (!isValidObjectId(chatId) || !Array.isArray(tags)) {
      return NextResponse.json(
        { success: false, message: "Invalid chatId or tags" },
        { status: 400 }
      );
    }

    const chatObjId = new ObjectId(chatId);
    const chat = await db.collection("chats").findOne({ _id: chatObjId });
    if (!chat) {
      return NextResponse.json(
        { success: false, message: "Chat not found" },
        { status: 404 }
      );
    }

    if (!isChatOwner(chat, user._id)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const cleanTags = Array.from(
      new Set(
        tags
          .map((t) => String(t || "").trim().replace(/^#/, "").slice(0, 24))
          .filter(Boolean)
      )
    ).slice(0, 6);

    await db.collection("chats").updateOne(
      { _id: chatObjId },
      { $set: { tags: cleanTags } }
    );

    return NextResponse.json({ success: true, tags: cleanTags });
  } catch (error) {
    console.error("Update tags error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

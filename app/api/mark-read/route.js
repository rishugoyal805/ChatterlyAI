import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { chatboxId } = await req.json();
    if (!isValidObjectId(chatboxId)) {
      return NextResponse.json({ message: "Invalid chatboxId" }, { status: 400 });
    }

    const { db } = await connectToDatabase();
    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatboxId) });

    if (!chatbox) {
      return NextResponse.json({ message: "Chatbox not found" }, { status: 404 });
    }

    if (!isParticipant(chatbox, authUser.email)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const messageIds = (chatbox.messages || [])
      .filter((id) =>
        id instanceof ObjectId ? true : isValidObjectId(String(id))
      )
      .map((id) => (typeof id === "string" ? new ObjectId(id) : id));

    if (messageIds.length > 0) {
      await db.collection("frnd_msg").updateMany(
        {
          _id: { $in: messageIds },
          readBy: { $exists: true, $ne: authUser.email },
        },
        { $addToSet: { readBy: authUser.email } }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Mark read error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

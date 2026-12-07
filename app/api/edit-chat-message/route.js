import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { messageId, newText } = await req.json();
    if (!isValidObjectId(messageId) || !newText || typeof newText !== "string") {
      return NextResponse.json(
        { success: false, error: "Missing or invalid fields" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const message = await db
      .collection("frnd_msg")
      .findOne({ _id: new ObjectId(messageId) });

    if (!message) {
      return NextResponse.json(
        { success: false, error: "Message not found" },
        { status: 404 }
      );
    }

    if (
      message.senderEmail?.toLowerCase() !== authUser.email?.toLowerCase()
    ) {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    await db
      .collection("frnd_msg")
      .updateOne(
        { _id: new ObjectId(messageId) },
        { $set: { text: newText } }
      );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Edit chat message failed:", error);
    return NextResponse.json(
      { success: false, error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

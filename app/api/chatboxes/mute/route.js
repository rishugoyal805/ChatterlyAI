import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isValidObjectId } from "@/lib/auth";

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

    const { chatboxId, mute } = await req.json();
    if (!isValidObjectId(chatboxId) || typeof mute !== "boolean") {
      return NextResponse.json(
        { success: false, message: "Invalid chatboxId or mute flag" },
        { status: 400 }
      );
    }

    await db.collection("users").updateOne(
      { _id: user._id },
      mute
        ? { $addToSet: { mutedChatboxes: chatboxId } }
        : { $pull: { mutedChatboxes: chatboxId } }
    );

    return NextResponse.json({ success: true, muted: mute });
  } catch (error) {
    console.error("Mute chatbox error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

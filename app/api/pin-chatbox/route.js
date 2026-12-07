import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { userEmail, chatboxId } = await req.json();

    if (userEmail && userEmail !== authUser.email) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    if (!isValidObjectId(chatboxId)) {
      return NextResponse.json(
        { success: false, message: "Missing or invalid parameters" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const chatObjectId = new ObjectId(chatboxId);

    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: chatObjectId });

    if (!chatbox) {
      return NextResponse.json(
        { success: false, message: "Chatbox not found." },
        { status: 404 }
      );
    }

    if (!isParticipant(chatbox, authUser.email)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const newPinnedState = !chatbox?.pinned;

    await db.collection("chatboxes").updateOne(
      { _id: chatObjectId },
      { $set: { pinned: newPinnedState, lastModified: new Date() } }
    );

    return NextResponse.json({
      success: true,
      message: newPinnedState ? "Chat pinned to top." : "Chat unpinned.",
    });
  } catch (error) {
    console.error("Error pinning chatbox:", error);
    return NextResponse.json(
      { success: false, message: "Server error while pinning chat." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isValidObjectId } from "@/lib/auth";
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

    if (!chatbox.participants?.includes(authUser.email)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    if (Array.isArray(chatbox.messages) && chatbox.messages.length > 0) {
      const messageIds = chatbox.messages
        .filter((msgId) =>
          msgId instanceof ObjectId ? true : isValidObjectId(String(msgId))
        )
        .map((msgId) =>
          typeof msgId === "string" ? new ObjectId(msgId) : msgId
        );

      if (messageIds.length > 0) {
        await db
          .collection("frnd_msg")
          .deleteMany({ _id: { $in: messageIds } });
      }
    }

    await db.collection("chatboxes").deleteOne({ _id: chatObjectId });

    await db
      .collection("users")
      .updateMany({}, { $pull: { frnd_arr: { chatbox_id: chatObjectId } } });

    return NextResponse.json({
      success: true,
      message: "Chat and related messages deleted successfully.",
    });
  } catch (error) {
    console.error("Error deleting chatbox and messages:", error);
    return NextResponse.json(
      { success: false, message: "Server error while deleting chat." },
      { status: 500 }
    );
  }
}

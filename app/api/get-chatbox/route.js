import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const chatbox_id = searchParams.get("chatbox_id");

    if (!isValidObjectId(chatbox_id)) {
      return NextResponse.json(
        { error: "Invalid chatbox_id" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatbox_id) });

    if (!chatbox) {
      return NextResponse.json({ error: "Chatbox not found" }, { status: 404 });
    }

    if (
      !isParticipant(chatbox, authUser.email) ||
      chatbox.deletedBy?.some(
        (e) => String(e).toLowerCase() === authUser.email.toLowerCase()
      )
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json({ chatbox });
  } catch (error) {
    console.error("Get chatbox error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

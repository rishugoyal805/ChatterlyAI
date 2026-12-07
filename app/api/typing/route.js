import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { getTypingUsers, setTypingStatus } from "@/lib/typing-store";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const chatboxId = searchParams.get("chatboxId");
    if (!isValidObjectId(chatboxId)) {
      return NextResponse.json({ typingUsers: [] });
    }

    const { db } = await connectToDatabase();
    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatboxId) }, { projection: { participants: 1 } });

    if (!chatbox || !isParticipant(chatbox, authUser.email)) {
      return NextResponse.json({ typingUsers: [] });
    }

    const typingUsers = await getTypingUsers(chatboxId, authUser.email);
    return NextResponse.json({ typingUsers });
  } catch (error) {
    console.error("Typing GET error:", error);
    return NextResponse.json({ typingUsers: [] });
  }
}

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { chatboxId, isTyping } = await req.json();
    if (!isValidObjectId(chatboxId)) {
      return NextResponse.json({ message: "Invalid chatboxId" }, { status: 400 });
    }

    const { db } = await connectToDatabase();
    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatboxId) }, { projection: { participants: 1 } });

    if (!chatbox || !isParticipant(chatbox, authUser.email)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    await setTypingStatus(chatboxId, authUser.email, Boolean(isTyping));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Typing POST error:", error);
    return NextResponse.json({ success: false }, { status: 500 });
  }
}

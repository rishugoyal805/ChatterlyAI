import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { checkDirectChatBlockState } from "@/lib/block-utils";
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

    const { chatboxId, question, options, allowMultiple = false } = await req.json();
    const cleanQuestion = typeof question === "string" ? question.trim().slice(0, 200) : "";
    const cleanOptions = Array.isArray(options)
      ? options.map((o) => String(o || "").trim().slice(0, 100)).filter(Boolean)
      : [];

    if (!isValidObjectId(chatboxId) || !cleanQuestion || cleanOptions.length < 2) {
      return NextResponse.json(
        { success: false, message: "Poll question and at least 2 options are required." },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const chatboxObjId = new ObjectId(chatboxId);
    const chatbox = await db.collection("chatboxes").findOne({ _id: chatboxObjId });

    if (!chatbox) {
      return NextResponse.json({ success: false, message: "Chat not found" }, { status: 404 });
    }

    if (!isParticipant(chatbox, authUser.email)) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const blockState = await checkDirectChatBlockState(db, chatbox, authUser.email);
    if (blockState.isBlocked) {
      return NextResponse.json(
        {
          success: false,
          message: blockState.blockedByMe
            ? "Unblock this user to create a poll."
            : "Cannot create polls in a blocked chat.",
        },
        { status: 403 }
      );
    }

    const poll = {
      question: cleanQuestion,
      allowMultiple: Boolean(allowMultiple),
      options: cleanOptions.slice(0, 6).map((text, idx) => ({
        id: `opt-${idx}-${Date.now()}`,
        text,
        votes: [],
      })),
    };

    const now = new Date();
    const msgDoc = {
      _id: new ObjectId(),
      senderEmail: authUser.email,
      text: `Poll: ${cleanQuestion}`,
      timestamp: now,
      readBy: [authUser.email],
      poll,
    };

    await db.collection("frnd_msg").insertOne(msgDoc);
    await db.collection("chatboxes").updateOne(
      { _id: chatboxObjId },
      {
        $push: { messages: msgDoc._id },
        $set: { lastModified: now },
      }
    );

    return NextResponse.json({
      success: true,
      message: {
        ...msgDoc,
        _id: msgDoc._id.toString(),
        roomId: chatboxId,
        chatboxId,
      },
    });
  } catch (error) {
    console.error("Create poll error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

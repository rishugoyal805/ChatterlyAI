import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import {
  getAuthenticatedDbUser,
  isChatOwner,
  isValidObjectId,
} from "@/lib/auth";
import {
  getAiSocketHttpBase,
  getInternalSecretHeaders,
} from "@/lib/internal-auth";
import { ObjectId } from "mongodb";
import axios from "axios";

export async function POST(req) {
  try {
    const { target, convoId } = await req.json();

    if (!target || !isValidObjectId(convoId)) {
      return NextResponse.json(
        { error: "Missing or invalid fields" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const currentUser = await getAuthenticatedDbUser(db, req);
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const usersCollection = db.collection("users");
    const chatsCollection = db.collection("chats");

    const chatDoc = await chatsCollection.findOne({
      convoId: new ObjectId(convoId),
    });

    if (!chatDoc) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }

    if (!isChatOwner(chatDoc, currentUser._id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const targetUser = await usersCollection.findOne({
      $or: [{ email: target }, { nickname: target }],
    });

    if (!targetUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const chatId = chatDoc._id;

    await chatsCollection.updateOne(
      { _id: chatId },
      { $addToSet: { owners: new ObjectId(targetUser._id) } }
    );

    await usersCollection.updateOne(
      { _id: new ObjectId(targetUser._id) },
      { $addToSet: { chats_arr: chatId } }
    );

    await db.collection("notifications").insertOne({
      userEmail: targetUser.email,
      type: "chat_shared",
      title: "AI chat shared with you",
      body: `${currentUser.name || currentUser.email} shared "${chatDoc.name || "Untitled Chat"}" with you.`,
      refId: chatDoc.convoId.toString(),
      read: false,
      createdAt: new Date(),
    });

    const aiSocketUrl = getAiSocketHttpBase();

    try {
      await axios.post(
        `${aiSocketUrl}/emit-share`,
        {
          targetEmail: targetUser.email,
          chatbox: {
            _id: chatDoc._id,
            name: chatDoc.name || "Shared Chat",
            convoId: chatDoc.convoId.toString(),
          },
        },
        { headers: getInternalSecretHeaders() }
      );
    } catch (socketErr) {
      console.error("Socket notify failed:", socketErr.message);
    }

    return NextResponse.json(
      { message: "Chat shared successfully" },
      { status: 200 }
    );
  } catch (err) {
    console.error("Share Error:", err);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

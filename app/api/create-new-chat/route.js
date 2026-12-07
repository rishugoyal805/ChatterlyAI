import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser } from "@/lib/auth";

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);

    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const convoResult = await db
      .collection("conversations")
      .insertOne({ messages: [] });

    const chatResult = await db.collection("chats").insertOne({
      name: "New Chat",
      convoId: convoResult.insertedId,
      owners: [user._id],
      priority: "normal",
    });

    await db
      .collection("users")
      .updateOne(
        { _id: user._id },
        { $push: { chats_arr: chatResult.insertedId } }
      );

    return NextResponse.json({
      _id: chatResult.insertedId.toString(),
      convoId: convoResult.insertedId.toString(),
      name: "New Chat",
      priority: "normal",
      ownersCount: 1,
    });
  } catch (error) {
    console.error("Error creating new chat:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

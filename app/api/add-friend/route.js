import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isValidObjectId } from "@/lib/auth";
import { isEitherBlocked } from "@/lib/block-utils";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    let userEmail, friendEmail, friendName, chatboxId;

    try {
      const body = await req.json();
      userEmail = body.userEmail;
      friendEmail = body.friendEmail;
      friendName = body.friendName;
      chatboxId = body.chatboxId;
    } catch {
      return NextResponse.json(
        { message: "Invalid JSON body" },
        { status: 400 }
      );
    }

    if (!userEmail || !friendEmail || !isValidObjectId(chatboxId)) {
      return NextResponse.json(
        { message: "Missing or invalid parameters" },
        { status: 400 }
      );
    }

    if (userEmail !== authUser.email) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const { db } = await connectToDatabase();
    const chatboxObjectId = new ObjectId(chatboxId);

    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: chatboxObjectId });
    if (!chatbox || !chatbox.participants?.includes(userEmail)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const me = await db.collection("users").findOne({ email: userEmail });
    const friend = await db.collection("users").findOne({ email: friendEmail });

    if (!me || !friend) {
      return NextResponse.json(
        { message: "User or friend not found" },
        { status: 404 }
      );
    }

    if (isEitherBlocked(me, friend).eitherBlocked) {
      return NextResponse.json(
        { message: "Cannot add blocked user to chat." },
        { status: 403 }
      );
    }

    const hasEntry = (userDoc) =>
      Array.isArray(userDoc.frnd_arr) &&
      userDoc.frnd_arr.some(
        (f) => f?.chatbox_id?.toString() === chatboxId
      );

    if (!hasEntry(me)) {
      await db.collection("users").updateOne(
        { email: userEmail },
        {
          $addToSet: {
            frnd_arr: {
              chatbox_id: chatboxObjectId,
              email: friendEmail,
              name: friendName || friend.name || "",
              lastModified: new Date(),
            },
          },
        }
      );
    }

    if (!hasEntry(friend)) {
      await db.collection("users").updateOne(
        { email: friendEmail },
        {
          $addToSet: {
            frnd_arr: {
              chatbox_id: chatboxObjectId,
              email: userEmail,
              name: me.name || "",
              lastModified: new Date(),
            },
          },
        }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Friend (chatbox) added successfully",
    });
  } catch (err) {
    console.error("Add friend failed:", err);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

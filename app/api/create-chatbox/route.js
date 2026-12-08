import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser } from "@/lib/auth";
import { findUserByEmail } from "@/lib/validation";
import { isEitherBlocked } from "@/lib/block-utils";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { userEmail, friendEmail, friendName } = await req.json();

    if (userEmail && userEmail !== authUser.email) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const effectiveUserEmail = userEmail || authUser.email;

    if (!effectiveUserEmail || !friendEmail || !friendName) {
      return NextResponse.json(
        { success: false, message: "Enter friend name and email both" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();

    const friend = await db.collection("users").findOne({
      $or: [{ email: friendEmail }, { nickname: friendEmail }],
    });

    if (!friend) {
      return NextResponse.json(
        { success: false, message: "Friend not found." },
        { status: 404 }
      );
    }

    const me = await findUserByEmail(db, effectiveUserEmail);
    if (isEitherBlocked(me, friend).eitherBlocked) {
      return NextResponse.json(
        { success: false, message: "Unable to create chat with this user." },
        { status: 403 }
      );
    }

    const actualFriendEmail = friend.email;

    const existing = await db.collection("chatboxes").findOne({
      participants: { $all: [effectiveUserEmail, actualFriendEmail] },
    });

    if (existing) {
      if (existing.deletedBy?.includes(effectiveUserEmail)) {
        await db.collection("chatboxes").updateOne(
          { _id: existing._id },
          { $pull: { deletedBy: effectiveUserEmail } }
        );
        await db.collection("users").updateOne(
          { email: effectiveUserEmail },
          {
            $addToSet: {
              frnd_arr: {
                chatbox_id: existing._id,
                email: actualFriendEmail,
                name: friendName || "",
                lastModified: new Date(),
              },
            },
          }
        );
        return NextResponse.json({
          success: true,
          chatbox: existing,
          friend: {
            email: friend.email,
            name: friendName,
          },
        });
      }
      return NextResponse.json({
        success: false,
        message: "Chat already exists.",
      });
    }

    const chatbox = {
      participants: [effectiveUserEmail, actualFriendEmail],
      messages: [],
      lastModified: new Date(),
    };

    const result = await db.collection("chatboxes").insertOne(chatbox);
    const insertedId = result.insertedId;

    const friendEntryForUser = {
      chatbox_id: insertedId,
      email: actualFriendEmail,
      name: friendName || "",
      lastModified: new Date(),
    };

    const friendEntryForFriend = {
      chatbox_id: insertedId,
      email: effectiveUserEmail,
      name: me?.name || "",
      lastModified: new Date(),
    };

    await db
      .collection("users")
      .updateOne(
        { email: effectiveUserEmail },
        { $addToSet: { frnd_arr: friendEntryForUser } }
      );
    await db
      .collection("users")
      .updateOne(
        { email: actualFriendEmail },
        { $addToSet: { frnd_arr: friendEntryForFriend } }
      );

    return NextResponse.json({
      success: true,
      chatbox: { ...chatbox, _id: insertedId },
      friend: {
        email: friend.email,
        name: friendName,
      },
    });
  } catch (error) {
    console.error("Create chatbox error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

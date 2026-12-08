import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { findUserByEmail, isValidEmail, normalizeEmail } from "@/lib/validation";
import { isEitherBlocked } from "@/lib/block-utils";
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

    const { chatboxId, memberEmail, groupName } = await req.json();

    if (!isValidObjectId(chatboxId)) {
      return NextResponse.json(
        { success: false, message: "Invalid chatboxId" },
        { status: 400 }
      );
    }

    const normalizedMember = normalizeEmail(memberEmail);
    if (!isValidEmail(normalizedMember)) {
      return NextResponse.json(
        { success: false, message: "Please enter a valid member email" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const chatboxObjId = new ObjectId(chatboxId);
    const chatbox = await db.collection("chatboxes").findOne({ _id: chatboxObjId });

    if (!chatbox) {
      return NextResponse.json(
        { success: false, message: "Chat not found" },
        { status: 404 }
      );
    }

    if (!isParticipant(chatbox, authUser.email)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const targetUser = await findUserByEmail(db, normalizedMember);
    if (!targetUser) {
      return NextResponse.json(
        { success: false, message: "No user found with that email" },
        { status: 404 }
      );
    }

    const callerDoc = await findUserByEmail(db, authUser.email);
    if (isEitherBlocked(callerDoc, targetUser).eitherBlocked) {
      return NextResponse.json(
        { success: false, message: "Cannot add this user to the group due to block settings." },
        { status: 403 }
      );
    }

    if (
      Array.isArray(chatbox.participants) &&
      chatbox.participants.some(
        (p) => String(p).toLowerCase() === targetUser.email.toLowerCase()
      )
    ) {
      return NextResponse.json(
        { success: false, message: "User is already a member of this chat" },
        { status: 400 }
      );
    }

    const now = new Date();
    const nextParticipants = [...(chatbox.participants || []), targetUser.email];
    const cleanGroupName =
      typeof groupName === "string" && groupName.trim()
        ? groupName.trim()
        : chatbox.groupName || null;

    const updateSet = {
      isGroup: nextParticipants.length > 2,
      lastModified: now,
      admins:
        Array.isArray(chatbox.admins) && chatbox.admins.length > 0
          ? chatbox.admins
          : [authUser.email],
    };
    if (cleanGroupName) {
      updateSet.groupName = cleanGroupName;
    }

    await db.collection("chatboxes").updateOne(
      { _id: chatboxObjId },
      {
        $addToSet: { participants: targetUser.email },
        $pull: { deletedBy: targetUser.email },
        $set: updateSet,
      }
    );

    const hasChatbox =
      Array.isArray(targetUser.frnd_arr) &&
      targetUser.frnd_arr.some((f) => f?.chatbox_id?.toString() === chatboxId);

    const fallbackLabel =
      cleanGroupName ||
      nextParticipants
        .filter((p) => p.toLowerCase() !== targetUser.email.toLowerCase())
        .map((p) => p.split("@")[0])
        .join(", ");

    if (!hasChatbox) {
      await db.collection("users").updateOne(
        { _id: targetUser._id },
        {
          $addToSet: {
            frnd_arr: {
              chatbox_id: chatboxObjId,
              email: authUser.email,
              name: fallbackLabel,
              lastModified: now,
            },
          },
        }
      );
    }

    await db.collection("notifications").insertOne({
      userEmail: targetUser.email,
      type: "group_invite",
      title: "Added to group chat",
      body: `${authUser.name || authUser.email} added you to ${fallbackLabel || "a group chat"}.`,
      refId: chatboxId,
      read: false,
      createdAt: now,
    });

    const updatedChatbox = await db
      .collection("chatboxes")
      .findOne({ _id: chatboxObjId });

    return NextResponse.json({
      success: true,
      chatbox: updatedChatbox,
      addedMember: {
        email: targetUser.email,
        name: targetUser.name || targetUser.email.split("@")[0],
      },
    });
  } catch (error) {
    console.error("Add chat member error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

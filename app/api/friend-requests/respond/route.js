import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isValidObjectId } from "@/lib/auth";
import { findUserByEmail } from "@/lib/validation";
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

    const { requestId, action } = await req.json();
    if (
      !isValidObjectId(requestId) ||
      !["accept", "decline", "cancel"].includes(action)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid requestId or action" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const reqObjId = new ObjectId(requestId);
    const friendReq = await db
      .collection("friend_requests")
      .findOne({ _id: reqObjId });

    if (!friendReq) {
      return NextResponse.json(
        { success: false, message: "Friend request not found" },
        { status: 404 }
      );
    }

    if (action === "cancel") {
      if (friendReq.fromEmail.toLowerCase() !== authUser.email.toLowerCase()) {
        return NextResponse.json(
          { success: false, message: "Forbidden" },
          { status: 403 }
        );
      }
      if (friendReq.status !== "pending") {
        return NextResponse.json(
          { success: false, message: "Request already handled" },
          { status: 400 }
        );
      }
      await db.collection("friend_requests").deleteOne({ _id: reqObjId });
      await db
        .collection("notifications")
        .deleteMany({ refId: requestId, type: "friend_request" });
      return NextResponse.json({ success: true, status: "cancelled" });
    }

    if (friendReq.toEmail.toLowerCase() !== authUser.email.toLowerCase()) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    if (friendReq.status !== "pending") {
      return NextResponse.json(
        { success: false, message: "Request already handled" },
        { status: 400 }
      );
    }

    if (action === "decline") {
      await db
        .collection("friend_requests")
        .updateOne(
          { _id: reqObjId },
          { $set: { status: "declined", updatedAt: new Date() } }
        );
      await db
        .collection("notifications")
        .updateMany(
          { refId: requestId, userEmail: friendReq.toEmail },
          { $set: { read: true } }
        );
      return NextResponse.json({ success: true, status: "declined" });
    }

    const senderDoc = await findUserByEmail(db, friendReq.fromEmail);
    const receiverDoc = await findUserByEmail(db, friendReq.toEmail);

    if (isEitherBlocked(senderDoc, receiverDoc).eitherBlocked) {
      return NextResponse.json(
        {
          success: false,
          message: "Cannot accept friend request because one user has blocked the other.",
        },
        { status: 403 }
      );
    }

    // Accept: create 1:1 chatbox if it doesn't already exist
    let chatbox = await db.collection("chatboxes").findOne({
      participants: { $all: [friendReq.fromEmail, friendReq.toEmail], $size: 2 },
    });

    if (!chatbox) {
      const newChatbox = {
        participants: [friendReq.fromEmail, friendReq.toEmail],
        messages: [],
        lastModified: new Date(),
      };
      const insertRes = await db.collection("chatboxes").insertOne(newChatbox);
      chatbox = { ...newChatbox, _id: insertRes.insertedId };
    } else if (Array.isArray(chatbox.deletedBy) && chatbox.deletedBy.length > 0) {
      await db.collection("chatboxes").updateOne(
        { _id: chatbox._id },
        { $pull: { deletedBy: { $in: [friendReq.fromEmail, friendReq.toEmail] } } }
      );
    }

    const chatboxId = chatbox._id;
    const now = new Date();

    const hasChatbox = (userDoc) =>
      Array.isArray(userDoc?.frnd_arr) &&
      userDoc.frnd_arr.some((f) => f?.chatbox_id?.toString() === chatboxId.toString());

    if (senderDoc && !hasChatbox(senderDoc)) {
      await db.collection("users").updateOne(
        { _id: senderDoc._id },
        {
          $addToSet: {
            frnd_arr: {
              chatbox_id: chatboxId,
              email: friendReq.toEmail,
              name: friendReq.nicknameForFriend || friendReq.toName || "",
              lastModified: now,
            },
          },
        }
      );
    }

    if (receiverDoc && !hasChatbox(receiverDoc)) {
      await db.collection("users").updateOne(
        { _id: receiverDoc._id },
        {
          $addToSet: {
            frnd_arr: {
              chatbox_id: chatboxId,
              email: friendReq.fromEmail,
              name: friendReq.fromName || "",
              lastModified: now,
            },
          },
        }
      );
    }

    await db
      .collection("friend_requests")
      .updateOne(
        { _id: reqObjId },
        { $set: { status: "accepted", updatedAt: now } }
      );

    await db
      .collection("notifications")
      .updateMany(
        { refId: requestId, userEmail: friendReq.toEmail },
        { $set: { read: true } }
      );

    await db.collection("notifications").insertOne({
      userEmail: friendReq.fromEmail,
      type: "friend_accepted",
      title: "Friend request accepted",
      body: `${friendReq.toName || friendReq.toEmail} accepted your friend request.`,
      refId: chatboxId.toString(),
      read: false,
      createdAt: now,
    });

    return NextResponse.json({
      success: true,
      status: "accepted",
      chatbox,
      friend: {
        chatbox_id: chatboxId,
        email: friendReq.fromEmail,
        name: friendReq.fromName || friendReq.fromEmail,
        lastModified: now.toISOString(),
        pinned: false,
        unreadCount: 0,
      },
    });
  } catch (error) {
    console.error("Respond to friend request error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

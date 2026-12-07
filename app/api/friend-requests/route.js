import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser } from "@/lib/auth";
import { findUserByEmail } from "@/lib/validation";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function emailRegex(email) {
  return { $regex: `^${escapeRegex(email.trim())}$`, $options: "i" };
}

export async function GET(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { db } = await connectToDatabase();
    const matchEmail = emailRegex(authUser.email);

    const [incoming, outgoing] = await Promise.all([
      db
        .collection("friend_requests")
        .find({ toEmail: matchEmail, status: "pending" })
        .sort({ createdAt: -1 })
        .toArray(),
      db
        .collection("friend_requests")
        .find({ fromEmail: matchEmail, status: "pending" })
        .sort({ createdAt: -1 })
        .toArray(),
    ]);

    return NextResponse.json({ incoming, outgoing });
  } catch (error) {
    console.error("Get friend requests error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { friendEmail, friendName } = await req.json();
    if (!friendEmail || typeof friendEmail !== "string" || !friendEmail.trim()) {
      return NextResponse.json(
        { success: false, message: "Friend email or nickname is required." },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const sender = await findUserByEmail(db, authUser.email);
    if (!sender) {
      return NextResponse.json(
        { success: false, message: "Sender account not found." },
        { status: 404 }
      );
    }

    const trimmedTarget = friendEmail.trim();
    let targetUser = await findUserByEmail(db, trimmedTarget);
    if (!targetUser) {
      targetUser = await db
        .collection("users")
        .findOne({ nickname: trimmedTarget });
    }

    if (!targetUser) {
      return NextResponse.json(
        { success: false, message: "User not found." },
        { status: 404 }
      );
    }

    if (targetUser.email.toLowerCase() === sender.email.toLowerCase()) {
      return NextResponse.json(
        { success: false, message: "You cannot send a request to yourself." },
        { status: 400 }
      );
    }

    const senderBlocked = Array.isArray(sender.blockedUsers)
      ? sender.blockedUsers.map((e) => String(e).toLowerCase())
      : [];
    const targetBlocked = Array.isArray(targetUser.blockedUsers)
      ? targetUser.blockedUsers.map((e) => String(e).toLowerCase())
      : [];

    if (
      senderBlocked.includes(targetUser.email.toLowerCase()) ||
      targetBlocked.includes(sender.email.toLowerCase())
    ) {
      return NextResponse.json(
        { success: false, message: "Unable to send friend request to this user." },
        { status: 403 }
      );
    }

    const existingChat = await db.collection("chatboxes").findOne({
      participants: { $all: [sender.email, targetUser.email] },
    });

    const isDeletedFor = (chat, email) =>
      Array.isArray(chat?.deletedBy) &&
      chat.deletedBy.some((e) => String(e).toLowerCase() === email.toLowerCase());

    if (
      existingChat &&
      !isDeletedFor(existingChat, sender.email) &&
      !isDeletedFor(existingChat, targetUser.email)
    ) {
      return NextResponse.json({
        success: false,
        alreadyConnected: true,
        chatboxId: existingChat._id.toString(),
        message: "Chat already exists with this user.",
      });
    }

    const senderRegex = emailRegex(sender.email);
    const targetRegex = emailRegex(targetUser.email);

    const existingReq = await db.collection("friend_requests").findOne({
      $or: [
        { fromEmail: senderRegex, toEmail: targetRegex, status: "pending" },
        { fromEmail: targetRegex, toEmail: senderRegex, status: "pending" },
      ],
    });

    if (existingReq) {
      return NextResponse.json({
        success: false,
        message:
          existingReq.fromEmail.toLowerCase() === sender.email.toLowerCase()
            ? "Friend request already sent."
            : "This user already sent you a friend request. Check your Requests list!",
      });
    }

    const requestDoc = {
      fromEmail: sender.email,
      fromName: sender.name || sender.email.split("@")[0],
      toEmail: targetUser.email,
      toName: targetUser.name || targetUser.email.split("@")[0],
      nicknameForFriend:
        typeof friendName === "string" && friendName.trim()
          ? friendName.trim()
          : targetUser.name || targetUser.email.split("@")[0],
      status: "pending",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const insertRes = await db
      .collection("friend_requests")
      .insertOne(requestDoc);

    await db.collection("notifications").insertOne({
      userEmail: targetUser.email,
      type: "friend_request",
      title: "New friend request",
      body: `${requestDoc.fromName} (${sender.email}) wants to chat with you.`,
      refId: insertRes.insertedId.toString(),
      read: false,
      createdAt: new Date(),
    });

    return NextResponse.json({
      success: true,
      request: { ...requestDoc, _id: insertRes.insertedId },
      message: "Friend request sent!",
    });
  } catch (error) {
    console.error("Create friend request error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

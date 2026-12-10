import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isValidObjectId } from "@/lib/auth";
import { clearSessionCookies } from "@/lib/session-cookies";
import { ObjectId } from "mongodb";
import bcrypt from "bcryptjs";

export async function DELETE(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { confirmEmail, password } = await req.json();
    if (
      !confirmEmail ||
      confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()
    ) {
      return NextResponse.json(
        { success: false, message: "Confirmation email does not match." },
        { status: 400 }
      );
    }

    if (user.password) {
      if (!password) {
        return NextResponse.json(
          { success: false, message: "Password is required to delete account." },
          { status: 400 }
        );
      }
      const valid = await bcrypt.compare(password, user.password);
      if (!valid) {
        return NextResponse.json(
          { success: false, message: "Incorrect password." },
          { status: 400 }
        );
      }
    }

    // 1. Clean up AI chats owned solely by this user, detach from shared ones
    const chatIds = Array.isArray(user.chats_arr)
      ? user.chats_arr
          .filter((id) => isValidObjectId(String(id)))
          .map((id) => new ObjectId(String(id)))
      : [];

    if (chatIds.length > 0) {
      const chats = await db
        .collection("chats")
        .find({ _id: { $in: chatIds } })
        .toArray();

      for (const chat of chats) {
        const remainingOwners = (chat.owners || []).filter(
          (oid) => oid.toString() !== user._id.toString()
        );
        if (remainingOwners.length === 0) {
          if (chat.convoId && isValidObjectId(String(chat.convoId))) {
            const convo = await db
              .collection("conversations")
              .findOne({ _id: new ObjectId(String(chat.convoId)) });
            const msgIds = (convo?.messages || [])
              .flatMap((p) => [p.userMessageId, p.aiResponseId])
              .filter((id) => id && isValidObjectId(String(id)))
              .map((id) => new ObjectId(String(id)));
            if (msgIds.length > 0) {
              await db.collection("messages").deleteMany({ _id: { $in: msgIds } });
            }
            await db
              .collection("conversations")
              .deleteOne({ _id: new ObjectId(String(chat.convoId)) });
          }
          await db.collection("chats").deleteOne({ _id: chat._id });
        } else {
          await db
            .collection("chats")
            .updateOne({ _id: chat._id }, { $pull: { owners: user._id } });
        }
      }
    }

    // 2. Remove from friend/group chatboxes
    await db
      .collection("chatboxes")
      .updateMany(
        { participants: { $in: [user.email, user.email.toLowerCase()] } },
        {
          $pull: { participants: user.email, admins: user.email },
          $addToSet: { deletedBy: user.email },
        }
      );

    // 3. Delete bookmarks, friend requests, notifications, password resets, and user record
    await Promise.all([
      db.collection("bookmarks").deleteMany({ userEmail: user.email }),
      db.collection("friend_requests").deleteMany({
        $or: [{ fromEmail: user.email }, { toEmail: user.email }],
      }),
      db.collection("notifications").deleteMany({ userEmail: user.email }),
      db.collection("password_resets").deleteMany({ email: user.email }),
      db.collection("users").deleteOne({ _id: user._id }),
    ]);

    const response = NextResponse.json({
      success: true,
      message: "Account permanently deleted.",
    });
    const cookieStore = await cookies();
    clearSessionCookies(response, cookieStore, req);
    return response;
  } catch (error) {
    console.error("Delete account error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

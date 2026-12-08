import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";
import crypto from "node:crypto";

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { action, chatboxId, code } = await req.json();

    if (action === "create") {
      if (!isValidObjectId(chatboxId)) {
        return NextResponse.json({ success: false, message: "Invalid chatboxId" }, { status: 400 });
      }
      const chatboxObjId = new ObjectId(chatboxId);
      const chatbox = await db.collection("chatboxes").findOne({ _id: chatboxObjId });
      if (!chatbox || !isParticipant(chatbox, user.email)) {
        return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
      }

      const inviteCode =
        chatbox.inviteCode || crypto.randomBytes(6).toString("hex");
      if (!chatbox.inviteCode) {
        await db.collection("chatboxes").updateOne(
          { _id: chatboxObjId },
          { $set: { inviteCode } }
        );
      }
      return NextResponse.json({ success: true, inviteCode });
    }

    if (action === "join") {
      const cleanCode = typeof code === "string" ? code.trim() : "";
      if (!cleanCode) {
        return NextResponse.json({ success: false, message: "Missing invite code" }, { status: 400 });
      }

      const chatbox = await db
        .collection("chatboxes")
        .findOne({ inviteCode: cleanCode });
      if (!chatbox) {
        return NextResponse.json(
          { success: false, message: "Invite link is invalid or expired." },
          { status: 404 }
        );
      }

      const now = new Date();
      const nextParticipants = Array.from(
        new Set([...(chatbox.participants || []), user.email])
      );

      const existingAdmins =
        Array.isArray(chatbox.admins) && chatbox.admins.length > 0
          ? chatbox.admins
          : chatbox.participants?.[0]
            ? [chatbox.participants[0]]
            : [];

      await db.collection("chatboxes").updateOne(
        { _id: chatbox._id },
        {
          $addToSet: { participants: user.email },
          $pull: { deletedBy: user.email },
          $set: {
            isGroup: nextParticipants.length > 2,
            admins: existingAdmins,
            lastModified: now,
          },
        }
      );

      const chatboxIdStr = chatbox._id.toString();
      const hasEntry =
        Array.isArray(user.frnd_arr) &&
        user.frnd_arr.some((f) => f?.chatbox_id?.toString() === chatboxIdStr);

      if (!hasEntry) {
        const label =
          chatbox.groupName ||
          nextParticipants
            .filter((p) => p.toLowerCase() !== user.email.toLowerCase())
            .map((p) => p.split("@")[0])
            .join(", ");

        await db.collection("users").updateOne(
          { _id: user._id },
          {
            $addToSet: {
              frnd_arr: {
                chatbox_id: chatbox._id,
                email: nextParticipants[0] || user.email,
                name: label,
                lastModified: now,
              },
            },
          }
        );
      }

      const updated = await db
        .collection("chatboxes")
        .findOne({ _id: chatbox._id });

      return NextResponse.json({
        success: true,
        chatbox: updated,
        friend: {
          chatbox_id: chatbox._id,
          email: nextParticipants.find((p) => p !== user.email) || user.email,
          name: chatbox.groupName || "Group Chat",
          isGroup: nextParticipants.length > 2,
          participants: nextParticipants,
          lastModified: now.toISOString(),
          pinned: false,
          unreadCount: 0,
        },
      });
    }

    return NextResponse.json(
      { success: false, message: "Invalid action" },
      { status: 400 }
    );
  } catch (error) {
    console.error("Chatbox invite error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

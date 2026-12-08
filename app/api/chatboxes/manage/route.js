import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { findUserByEmail, normalizeEmail } from "@/lib/validation";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const authUser = await getAuthenticatedDbUser(db, req);
    if (!authUser?.email) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { action, chatboxId, groupName, memberEmail } = await req.json();
    if (!isValidObjectId(chatboxId)) {
      return NextResponse.json(
        { success: false, message: "Invalid chatboxId" },
        { status: 400 }
      );
    }

    if (!["rename_group", "leave", "remove_member", "toggle_admin"].includes(action)) {
      return NextResponse.json(
        { success: false, message: "Invalid action" },
        { status: 400 }
      );
    }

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

    if (action === "rename_group") {
      const cleanName = typeof groupName === "string" ? groupName.trim().slice(0, 80) : "";
      if (!cleanName) {
        return NextResponse.json(
          { success: false, message: "Group name cannot be empty" },
          { status: 400 }
        );
      }

      await db.collection("chatboxes").updateOne(
        { _id: chatboxObjId },
        { $set: { groupName: cleanName, lastModified: new Date() } }
      );

      await db.collection("users").updateMany(
        { "frnd_arr.chatbox_id": chatboxObjId },
        { $set: { "frnd_arr.$.name": cleanName } }
      );

      return NextResponse.json({ success: true, groupName: cleanName });
    }

    const participants = Array.isArray(chatbox.participants)
      ? chatbox.participants
      : [];

    if (action === "leave") {
      const remaining = participants.filter(
        (p) => String(p).toLowerCase() !== authUser.email.toLowerCase()
      );

      await db.collection("users").updateOne(
        { _id: authUser._id },
        {
          $pull: {
            frnd_arr: { chatbox_id: chatboxObjId },
            mutedChatboxes: chatboxId,
          },
        }
      );

      if (remaining.length === 0) {
        const msgIds = (chatbox.messages || [])
          .filter((id) => isValidObjectId(String(id)))
          .map((id) => new ObjectId(String(id)));
        if (msgIds.length > 0) {
          await db.collection("frnd_msg").deleteMany({ _id: { $in: msgIds } });
        }
        await db.collection("chatboxes").deleteOne({ _id: chatboxObjId });
        return NextResponse.json({ success: true, deletedChatbox: true });
      }

      await db.collection("chatboxes").updateOne(
        { _id: chatboxObjId },
        {
          $set: {
            participants: remaining,
            isGroup: remaining.length > 2,
            lastModified: new Date(),
          },
        }
      );

      return NextResponse.json({ success: true, left: true });
    }

    const admins = Array.isArray(chatbox.admins) ? chatbox.admins : [];
    const callerIsAdmin =
      admins.length === 0 ||
      admins.some((a) => String(a).toLowerCase() === authUser.email.toLowerCase());

    if (action === "toggle_admin") {
      if (!callerIsAdmin) {
        return NextResponse.json(
          { success: false, message: "Only group admins can manage admin roles." },
          { status: 403 }
        );
      }
      const targetEmail = normalizeEmail(memberEmail);
      const targetActual = participants.find(
        (p) => String(p).toLowerCase() === targetEmail
      );
      if (!targetActual) {
        return NextResponse.json(
          { success: false, message: "Member is not in this chat" },
          { status: 404 }
        );
      }
      const alreadyAdmin = admins.some(
        (a) => String(a).toLowerCase() === targetEmail
      );
      const nextAdmins = alreadyAdmin
        ? admins.filter((a) => String(a).toLowerCase() !== targetEmail)
        : [...admins, targetActual];

      await db
        .collection("chatboxes")
        .updateOne({ _id: chatboxObjId }, { $set: { admins: nextAdmins } });

      return NextResponse.json({ success: true, admins: nextAdmins });
    }

    // remove_member
    if (!callerIsAdmin) {
      return NextResponse.json(
        { success: false, message: "Only group admins can remove members." },
        { status: 403 }
      );
    }

    const targetEmail = normalizeEmail(memberEmail);
    if (!targetEmail) {
      return NextResponse.json(
        { success: false, message: "memberEmail is required" },
        { status: 400 }
      );
    }

    if (targetEmail === authUser.email.toLowerCase()) {
      return NextResponse.json(
        { success: false, message: "Use Leave group to remove yourself." },
        { status: 400 }
      );
    }

    const targetActual = participants.find(
      (p) => String(p).toLowerCase() === targetEmail
    );
    if (!targetActual) {
      return NextResponse.json(
        { success: false, message: "Member is not in this chat" },
        { status: 404 }
      );
    }

    const remaining = participants.filter(
      (p) => String(p).toLowerCase() !== targetEmail
    );

    await db.collection("chatboxes").updateOne(
      { _id: chatboxObjId },
      {
        $set: {
          participants: remaining,
          isGroup: remaining.length > 2,
          lastModified: new Date(),
        },
      }
    );

    const targetUserDoc = await findUserByEmail(db, targetActual);
    if (targetUserDoc) {
      await db.collection("users").updateOne(
        { _id: targetUserDoc._id },
        {
          $pull: {
            frnd_arr: { chatbox_id: chatboxObjId },
            mutedChatboxes: chatboxId,
          },
        }
      );
    }

    return NextResponse.json({ success: true, participants: remaining });
  } catch (error) {
    console.error("Manage chatbox error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { normalizeEmail } from "@/lib/validation";
import { ObjectId } from "mongodb";
import { findUserByEmail } from "@/lib/validation";
import {
  getBlockedEmailSet,
  restoreDirectChatOnUnblock,
} from "@/lib/block-utils";

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json({
      blockedUsers: Array.isArray(user.blockedUsers) ? user.blockedUsers : [],
    });
  } catch (error) {
    console.error("Get blocked users error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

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

    const { targetEmail, chatboxId, action } = await req.json();
    const cleanTarget = normalizeEmail(targetEmail);

    if (!cleanTarget || !["block", "unblock", "unfriend"].includes(action)) {
      return NextResponse.json(
        { success: false, message: "Invalid request parameters" },
        { status: 400 }
      );
    }

    if (cleanTarget === user.email.toLowerCase()) {
      return NextResponse.json(
        { success: false, message: "Cannot perform this action on yourself" },
        { status: 400 }
      );
    }

    if (action === "unblock") {
      const unblockVariants = Array.from(
        new Set([cleanTarget, String(targetEmail || "").trim()].filter(Boolean))
      );
      await db.collection("users").updateOne(
        { _id: user._id },
        { $pull: { blockedUsers: { $in: unblockVariants } } }
      );
      const restored = await restoreDirectChatOnUnblock(db, user, cleanTarget);
      const targetDoc =
        restored?.targetUser || (await findUserByEmail(db, cleanTarget));
      const blockedByOther = targetDoc
        ? getBlockedEmailSet(targetDoc).has(normalizeEmail(user.email))
        : false;
      return NextResponse.json({
        success: true,
        action: "unblock",
        restoredChatboxId: restored?.chatboxIdStr || null,
        blockedByOther,
        isBlocked: blockedByOther,
      });
    }

    if (action === "block") {
      await db.collection("users").updateOne(
        { _id: user._id },
        { $addToSet: { blockedUsers: cleanTarget } }
      );

      await db.collection("friend_requests").updateMany(
        {
          $or: [
            { fromEmail: { $regex: `^${cleanTarget.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" }, toEmail: user.email, status: "pending" },
            { fromEmail: user.email, toEmail: { $regex: `^${cleanTarget.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" }, status: "pending" },
          ],
        },
        { $set: { status: "declined", updatedAt: new Date() } }
      );

      return NextResponse.json({
        success: true,
        action: "block",
        targetEmail: cleanTarget,
        isBlocked: true,
        blockedByMe: true,
      });
    }

    // For unfriend, detach 1:1 chatbox for both users if provided
    if (isValidObjectId(chatboxId)) {
      const chatboxObjId = new ObjectId(chatboxId);
      const chatbox = await db
        .collection("chatboxes")
        .findOne({ _id: chatboxObjId });

      if (chatbox && isParticipant(chatbox, user.email) && (chatbox.participants || []).length <= 2) {
        await db.collection("users").updateMany(
          {},
          { $pull: { frnd_arr: { chatbox_id: chatboxObjId } } }
        );
        await db.collection("chatboxes").updateOne(
          { _id: chatboxObjId },
          { $addToSet: { deletedBy: { $each: chatbox.participants || [user.email] } } }
        );
      }
    }

    return NextResponse.json({ success: true, action });
  } catch (error) {
    console.error("Block/unfriend error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

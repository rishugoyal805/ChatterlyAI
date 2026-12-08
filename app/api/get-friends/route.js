import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isValidObjectId } from "@/lib/auth";
import { findUserByEmail, normalizeEmail } from "@/lib/validation";
import { getBlockedEmailSet } from "@/lib/block-utils";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const email = searchParams.get("email") || authUser.email;

    if (email.toLowerCase() !== authUser.email.toLowerCase()) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const { db } = await connectToDatabase();
    const user = await findUserByEmail(db, email);

    if (!user) {
      return NextResponse.json({ friends: [] });
    }

    const effectiveEmail = user.email;

    const frndMap = {};
    if (Array.isArray(user.frnd_arr)) {
      user.frnd_arr.forEach((f) => {
        if (f && f.chatbox_id) {
          frndMap[f.chatbox_id.toString()] = {
            email: f.email,
            name: f.name || null,
            lastModified: f.lastModified || new Date(),
          };
        }
      });
    }

    const chatboxes = await db
      .collection("chatboxes")
      .find({ participants: effectiveEmail, deletedBy: { $ne: effectiveEmail } })
      .sort({ lastModified: -1 })
      .toArray();

    // Batch-compute unread counts across all chatboxes
    const msgToChatbox = new Map();
    const allMsgIds = [];
    for (const chat of chatboxes) {
      const cbIdStr = chat._id.toString();
      for (const mId of chat.messages || []) {
        const str = mId?.toString();
        if (str && isValidObjectId(str)) {
          msgToChatbox.set(str, cbIdStr);
          allMsgIds.push(new ObjectId(str));
        }
      }
    }

    const unreadByChatbox = new Map();
    if (allMsgIds.length > 0) {
      const unreadDocs = await db
        .collection("frnd_msg")
        .find({
          _id: { $in: allMsgIds },
          senderEmail: { $ne: effectiveEmail },
          readBy: { $exists: true, $ne: effectiveEmail },
        })
        .project({ _id: 1 })
        .toArray();

      for (const doc of unreadDocs) {
        const cbIdStr = msgToChatbox.get(doc._id.toString());
        if (cbIdStr) {
          unreadByChatbox.set(cbIdStr, (unreadByChatbox.get(cbIdStr) || 0) + 1);
        }
      }
    }

    const mutedSet = new Set(
      Array.isArray(user.mutedChatboxes)
        ? user.mutedChatboxes.map((id) => String(id))
        : []
    );
    const archivedSet = new Set(
      Array.isArray(user.archivedChatboxes)
        ? user.archivedChatboxes.map((id) => String(id))
        : []
    );

    const myBlockedSet = getBlockedEmailSet(user);
    const myEmailNormalized = normalizeEmail(effectiveEmail);

    // Batch-fetch blockedUsers for 1:1 peers in one query
    const directPeerEmails = Array.from(
      new Set(
        chatboxes
          .filter((chat) => !((chat.participants || []).length > 2 || Boolean(chat.isGroup)))
          .map((chat) =>
            (chat.participants || []).find(
              (p) => p.toLowerCase() !== effectiveEmail.toLowerCase()
            )
          )
          .filter(Boolean)
      )
    );

    const peerBlockedByOtherSet = new Set();
    if (directPeerEmails.length > 0) {
      const regexList = directPeerEmails.map(
        (e) => new RegExp(`^${e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")
      );
      const peerDocs = await db
        .collection("users")
        .find({ email: { $in: regexList } })
        .project({ email: 1, blockedUsers: 1 })
        .toArray();

      for (const peerDoc of peerDocs) {
        if (getBlockedEmailSet(peerDoc).has(myEmailNormalized)) {
          peerBlockedByOtherSet.add(normalizeEmail(peerDoc.email));
        }
      }
    }

    const friends = chatboxes.map((chat) => {
      const chatboxId = chat._id.toString();
      const otherParticipants = (chat.participants || []).filter(
        (p) => p.toLowerCase() !== effectiveEmail.toLowerCase()
      );
      const friendEmail = otherParticipants[0] || effectiveEmail;
      const isGroup = (chat.participants || []).length > 2 || Boolean(chat.isGroup);
      const fromArr = frndMap[chatboxId];
      const defaultGroupName = isGroup
        ? otherParticipants.map((p) => p.split("@")[0]).join(", ")
        : null;
      const peerNormalized = normalizeEmail(friendEmail);
      const blockedByMe = !isGroup && myBlockedSet.has(peerNormalized);
      const blockedByOther = !isGroup && peerBlockedByOtherSet.has(peerNormalized);

      return {
        chatbox_id: chat._id,
        email: friendEmail,
        name: fromArr?.name || chat.groupName || defaultGroupName || null,
        isGroup,
        participants: chat.participants || [],
        admins: Array.isArray(chat.admins) ? chat.admins : [],
        inviteCode: chat.inviteCode || null,
        lastModified: fromArr?.lastModified || chat.lastModified,
        pinned: chat.pinned || false,
        muted: mutedSet.has(chatboxId),
        archived: archivedSet.has(chatboxId),
        unreadCount: unreadByChatbox.get(chatboxId) || 0,
        blockedByMe,
        blockedByOther,
        isBlocked: blockedByMe || blockedByOther,
      };
    });

    return NextResponse.json({ friends });
  } catch (error) {
    console.error("Get friends error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

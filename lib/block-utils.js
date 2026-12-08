import { findUserByEmail, normalizeEmail } from "./validation.js";

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function exactEmailRegex(email) {
  return { $regex: `^${escapeRegex(String(email || "").trim())}$`, $options: "i" };
}

/**
 * Returns a lowercase Set of blocked emails from a user document.
 */
export function getBlockedEmailSet(userDoc) {
  return new Set(
    Array.isArray(userDoc?.blockedUsers)
      ? userDoc.blockedUsers.map((e) => normalizeEmail(e)).filter(Boolean)
      : []
  );
}

/**
 * Checks directional & mutual blocking between two user documents.
 */
export function isEitherBlocked(userA, userB) {
  const emailA = normalizeEmail(userA?.email);
  const emailB = normalizeEmail(userB?.email);
  const aBlockedB = Boolean(emailB && getBlockedEmailSet(userA).has(emailB));
  const bBlockedA = Boolean(emailA && getBlockedEmailSet(userB).has(emailA));
  return {
    aBlockedB,
    bBlockedA,
    eitherBlocked: aBlockedB || bBlockedA,
  };
}

/**
 * Determines whether a 1:1 chatbox is currently blocked in either direction
 * relative to viewerEmail. Group chats return non-blocked.
 */
export async function checkDirectChatBlockState(db, chatbox, viewerEmail) {
  const viewerClean = normalizeEmail(viewerEmail);
  const participants = Array.isArray(chatbox?.participants) ? chatbox.participants : [];
  const isGroup = participants.length > 2 || Boolean(chatbox?.isGroup);

  if (!chatbox || isGroup || !viewerClean) {
    return {
      isBlocked: false,
      blockedByMe: false,
      blockedByOther: false,
      otherEmail: null,
    };
  }

  const otherEmail =
    participants.find((p) => normalizeEmail(p) !== viewerClean) || null;
  if (!otherEmail) {
    return {
      isBlocked: false,
      blockedByMe: false,
      blockedByOther: false,
      otherEmail: null,
    };
  }

  const [viewerDoc, otherDoc] = await Promise.all([
    findUserByEmail(db, viewerClean),
    findUserByEmail(db, otherEmail),
  ]);

  const { aBlockedB, bBlockedA, eitherBlocked } = isEitherBlocked(
    viewerDoc,
    otherDoc
  );

  return {
    isBlocked: eitherBlocked,
    blockedByMe: aBlockedB,
    blockedByOther: bBlockedA,
    otherEmail: otherDoc?.email || otherEmail,
  };
}

/**
 * Restores a previously hidden 1:1 chatbox (e.g. blocked under legacy logic)
 * back into the user's visible chats and frnd_arr on unblock.
 */
export async function restoreDirectChatOnUnblock(db, userDoc, targetEmail) {
  if (!userDoc?.email || !targetEmail) return null;

  const targetUser = await findUserByEmail(db, targetEmail);
  const canonicalTargetEmail = targetUser?.email || normalizeEmail(targetEmail);

  const chatbox = await db.collection("chatboxes").findOne({
    isGroup: { $ne: true },
    $and: [
      { participants: { $size: 2 } },
      { participants: exactEmailRegex(userDoc.email) },
      { participants: exactEmailRegex(canonicalTargetEmail) },
    ],
  });

  if (!chatbox) return null;

  const userVariants = Array.from(
    new Set([userDoc.email, normalizeEmail(userDoc.email)].filter(Boolean))
  );

  await db.collection("chatboxes").updateOne(
    { _id: chatbox._id },
    { $pull: { deletedBy: { $in: userVariants } } }
  );

  const chatboxIdStr = chatbox._id.toString();
  const hasEntry =
    Array.isArray(userDoc.frnd_arr) &&
    userDoc.frnd_arr.some((f) => f?.chatbox_id?.toString() === chatboxIdStr);

  if (!hasEntry) {
    await db.collection("users").updateOne(
      { _id: userDoc._id },
      {
        $addToSet: {
          frnd_arr: {
            chatbox_id: chatbox._id,
            email: canonicalTargetEmail,
            name: targetUser?.name || "",
            lastModified: chatbox.lastModified || new Date(),
          },
        },
      }
    );
  }

  return {
    chatbox,
    targetUser,
    chatboxIdStr,
  };
}

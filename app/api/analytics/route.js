import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

function toDateKey(dateValue) {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const chatIds = Array.isArray(user.chats_arr)
      ? user.chats_arr.filter((id) => isValidObjectId(String(id))).map((id) => new ObjectId(String(id)))
      : [];

    const [aiChats, friendChatboxes, bookmarksCount] = await Promise.all([
      chatIds.length > 0
        ? db.collection("chats").find({ _id: { $in: chatIds } }).toArray()
        : Promise.resolve([]),
      db
        .collection("chatboxes")
        .find({ participants: user.email, deletedBy: { $ne: user.email } })
        .toArray(),
      db.collection("bookmarks").countDocuments({ userEmail: user.email }),
    ]);

    const convoIds = aiChats
      .map((c) => c.convoId)
      .filter((id) => id && isValidObjectId(String(id)))
      .map((id) => new ObjectId(String(id)));

    const conversations =
      convoIds.length > 0
        ? await db
            .collection("conversations")
            .find({ _id: { $in: convoIds } })
            .toArray()
        : [];

    const aiMsgIds = conversations
      .flatMap((conv) => (conv.messages || []).map((p) => p.userMessageId))
      .filter((id) => id && isValidObjectId(String(id)))
      .map((id) => new ObjectId(String(id)));

    const friendMsgIds = friendChatboxes
      .flatMap((cb) => cb.messages || [])
      .filter((id) => isValidObjectId(String(id)))
      .map((id) => new ObjectId(String(id)));

    const [aiMsgDocs, friendMsgDocs] = await Promise.all([
      aiMsgIds.length > 0
        ? db
            .collection("messages")
            .find({ _id: { $in: aiMsgIds } })
            .project({ createdAt: 1, timestamp: 1 })
            .toArray()
        : Promise.resolve([]),
      friendMsgIds.length > 0
        ? db
            .collection("frnd_msg")
            .find({ _id: { $in: friendMsgIds }, senderEmail: user.email })
            .project({ timestamp: 1, createdAt: 1 })
            .toArray()
        : Promise.resolve([]),
    ]);

    // Build last 7 days map
    const today = new Date();
    const days = [];
    const dailyMap = new Map();
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = toDateKey(d);
      const label = d.toLocaleDateString("en-US", { weekday: "short" });
      const row = { key, day: label, ai: 0, friend: 0 };
      days.push(row);
      dailyMap.set(key, row);
    }

    const activeDaySet = new Set();
    for (const doc of aiMsgDocs) {
      const key = toDateKey(doc.createdAt || doc.timestamp || doc._id?.getTimestamp?.());
      if (key) {
        activeDaySet.add(key);
        if (dailyMap.has(key)) dailyMap.get(key).ai += 1;
      }
    }
    for (const doc of friendMsgDocs) {
      const key = toDateKey(doc.timestamp || doc.createdAt || doc._id?.getTimestamp?.());
      if (key) {
        activeDaySet.add(key);
        if (dailyMap.has(key)) dailyMap.get(key).friend += 1;
      }
    }

    // Compute consecutive study streak (ending today or yesterday)
    let streak = 0;
    const cursor = new Date(today);
    const todayKey = toDateKey(cursor);
    if (!activeDaySet.has(todayKey)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (activeDaySet.has(toDateKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    return NextResponse.json({
      totals: {
        aiChats: aiChats.length,
        friendChats: friendChatboxes.length,
        aiQuestions: aiMsgDocs.length,
        friendMessages: friendMsgDocs.length,
        bookmarks: bookmarksCount,
      },
      studyStreak: streak,
      dailyActivity: days.map(({ day, ai, friend }) => ({ day, ai, friend })),
    });
  } catch (error) {
    console.error("Analytics error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

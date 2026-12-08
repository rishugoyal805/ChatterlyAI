import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { password: _password, ...safeProfile } = user;

    const chatIds = Array.isArray(user.chats_arr)
      ? user.chats_arr
          .filter((id) => isValidObjectId(String(id)))
          .map((id) => new ObjectId(String(id)))
      : [];

    const aiChats =
      chatIds.length > 0
        ? await db.collection("chats").find({ _id: { $in: chatIds } }).toArray()
        : [];

    const convoIds = aiChats
      .map((c) => c.convoId)
      .filter((id) => id && isValidObjectId(String(id)))
      .map((id) => new ObjectId(String(id)));

    const [conversations, friendChatboxes, bookmarks] = await Promise.all([
      convoIds.length > 0
        ? db
            .collection("conversations")
            .find({ _id: { $in: convoIds } })
            .toArray()
        : Promise.resolve([]),
      db
        .collection("chatboxes")
        .find({ participants: user.email, deletedBy: { $ne: user.email } })
        .toArray(),
      db.collection("bookmarks").find({ userEmail: user.email }).toArray(),
    ]);

    const aiMsgIds = conversations
      .flatMap((c) =>
        (c.messages || []).flatMap((p) => [p.userMessageId, p.aiResponseId])
      )
      .filter((id) => id && isValidObjectId(String(id)))
      .map((id) => new ObjectId(String(id)));

    const frndMsgIds = friendChatboxes
      .flatMap((cb) => cb.messages || [])
      .filter((id) => isValidObjectId(String(id)))
      .map((id) => new ObjectId(String(id)));

    const [aiMessages, friendMessages] = await Promise.all([
      aiMsgIds.length > 0
        ? db.collection("messages").find({ _id: { $in: aiMsgIds } }).toArray()
        : Promise.resolve([]),
      frndMsgIds.length > 0
        ? db.collection("frnd_msg").find({ _id: { $in: frndMsgIds } }).toArray()
        : Promise.resolve([]),
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      profile: safeProfile,
      aiChats,
      conversations,
      aiMessages,
      friendChatboxes,
      friendMessages,
      bookmarks,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="chatterlyai-export.json"',
      },
    });
  } catch (error) {
    console.error("Account export error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

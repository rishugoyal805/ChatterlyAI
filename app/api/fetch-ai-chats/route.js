import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);

    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    if (!Array.isArray(user.chats_arr) || user.chats_arr.length === 0) {
      return NextResponse.json({ chats: [] });
    }

    const chatIds = user.chats_arr
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));

    if (chatIds.length === 0) {
      return NextResponse.json({ chats: [] });
    }

    const chats = await db
      .collection("chats")
      .find({ _id: { $in: chatIds } })
      .project({
        name: 1,
        convoId: 1,
        lastModified: 1,
        priority: 1,
        owners: 1,
        isPublic: 1,
        tags: 1,
      })
      .toArray();

    chats.sort((a, b) => {
      const aHigh = a.priority === "high" ? 1 : 0;
      const bHigh = b.priority === "high" ? 1 : 0;
      if (aHigh !== bHigh) return bHigh - aHigh;

      const aTime = a.lastModified ? new Date(a.lastModified).getTime() : 0;
      const bTime = b.lastModified ? new Date(b.lastModified).getTime() : 0;
      return bTime - aTime;
    });

    const archivedSet = new Set(
      Array.isArray(user.archivedAiChatIds)
        ? user.archivedAiChatIds.map((id) => String(id))
        : []
    );

    const chatsWithCount = chats.map((chat) => ({
      ...chat,
      ownersCount: Array.isArray(chat.owners) ? chat.owners.length : 0,
      tags: Array.isArray(chat.tags) ? chat.tags : [],
      archived: archivedSet.has(chat._id.toString()),
    }));

    return NextResponse.json({ chats: chatsWithCount });
  } catch (error) {
    console.error("Error fetching user chats:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

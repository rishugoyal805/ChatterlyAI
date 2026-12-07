import { connectToDatabase } from "@/lib/mongodb";
import {
  getAuthenticatedUser,
  isParticipant,
  isValidObjectId,
} from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { messageIds } = await req.json();
    if (!Array.isArray(messageIds) || messageIds.length === 0) {
      return Response.json({ messages: [] });
    }

    const validIds = messageIds.filter((id) =>
      id instanceof ObjectId ? true : isValidObjectId(String(id))
    );
    if (validIds.length === 0) {
      return Response.json({ messages: [] });
    }

    const objectIds = validIds.map((id) => new ObjectId(id));
    const stringIds = objectIds.map((id) => id.toString());

    const { db } = await connectToDatabase();

    const candidateChatboxes = await db
      .collection("chatboxes")
      .find({ messages: { $in: [...objectIds, ...stringIds] } })
      .toArray();

    const authorizedChatbox = candidateChatboxes.find((cb) =>
      isParticipant(cb, authUser.email)
    );

    if (!authorizedChatbox) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const allowedSet = new Set(
      (authorizedChatbox.messages || []).map((id) => id.toString())
    );
    const allowedObjectIds = objectIds.filter((id) =>
      allowedSet.has(id.toString())
    );

    if (allowedObjectIds.length === 0) {
      return Response.json({ messages: [] });
    }

    const messages = await db
      .collection("frnd_msg")
      .find({ _id: { $in: allowedObjectIds } })
      .sort({ timestamp: 1 })
      .toArray();

    return Response.json({ messages });
  } catch (error) {
    console.error("Get messages error:", error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

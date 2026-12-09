import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isChatOwner, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { convoId, upToMessageId = null } = await req.json();
    if (!isValidObjectId(convoId)) {
      return NextResponse.json({ message: "Invalid convoId" }, { status: 400 });
    }

    const origConvoObjId = new ObjectId(convoId);
    const origChat = await db
      .collection("chats")
      .findOne({ convoId: origConvoObjId });

    const isOwner = origChat ? isChatOwner(origChat, user._id) : false;
    const isPublicShare = Boolean(origChat?.isPublic);
    if (!origChat || (!isOwner && !isPublicShare)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const origConversation = await db
      .collection("conversations")
      .findOne({ _id: origConvoObjId });

    const origPairs = Array.isArray(origConversation?.messages)
      ? origConversation.messages
      : [];

    let sliceEnd = origPairs.length;
    if (upToMessageId && isValidObjectId(String(upToMessageId))) {
      const idx = origPairs.findIndex(
        (p) =>
          String(p.userMessageId) === String(upToMessageId) ||
          String(p.aiResponseId) === String(upToMessageId)
      );
      if (idx !== -1) sliceEnd = idx + 1;
    }

    const selectedPairs = origPairs.slice(0, sliceEnd);
    const allIds = selectedPairs
      .flatMap((p) => [p.userMessageId, p.aiResponseId])
      .filter((id) => id && isValidObjectId(String(id)))
      .map((id) => new ObjectId(String(id)));

    const sourceDocs =
      allIds.length > 0
        ? await db
            .collection("messages")
            .find({ _id: { $in: allIds } })
            .toArray()
        : [];
    const docMap = new Map(sourceDocs.map((d) => [d._id.toString(), d]));

    const clonedPairs = [];
    const docsToInsert = [];

    for (const pair of selectedPairs) {
      const srcUser = pair.userMessageId
        ? docMap.get(String(pair.userMessageId))
        : null;
      const srcAi = pair.aiResponseId
        ? docMap.get(String(pair.aiResponseId))
        : null;

      let newUserId = null;
      let newAiId = null;

      if (srcUser) {
        const { _id: _uid, ...restUser } = srcUser;
        newUserId = new ObjectId();
        docsToInsert.push({ ...restUser, _id: newUserId });
      }
      if (srcAi) {
        const { _id: _aid, ...restAi } = srcAi;
        newAiId = new ObjectId();
        docsToInsert.push({ ...restAi, _id: newAiId });
      }

      if (newUserId || newAiId) {
        clonedPairs.push({
          userMessageId: newUserId,
          aiResponseId: newAiId,
        });
      }
    }

    if (docsToInsert.length > 0) {
      await db.collection("messages").insertMany(docsToInsert);
    }

    const newConvoRes = await db.collection("conversations").insertOne({
      messages: clonedPairs,
      createdAt: new Date(),
    });

    const branchName = isOwner
      ? `${(origChat.name || "Chat").slice(0, 60)} (Branch)`
      : `${(origChat.name || "Shared Study Chat").slice(0, 60)} (Copy)`;
    const now = new Date();
    const newChatDoc = {
      name: branchName,
      convoId: newConvoRes.insertedId,
      owners: [user._id],
      tags: Array.isArray(origChat.tags) ? origChat.tags : [],
      lastModified: now,
      createdAt: now,
    };

    const newChatRes = await db.collection("chats").insertOne(newChatDoc);
    await db.collection("users").updateOne(
      { _id: user._id },
      { $push: { chats_arr: newChatRes.insertedId } }
    );

    return NextResponse.json({
      success: true,
      convoId: newConvoRes.insertedId.toString(),
      chat: {
        ...newChatDoc,
        _id: newChatRes.insertedId,
        ownersCount: 1,
      },
    });
  } catch (error) {
    console.error("Fork chat error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

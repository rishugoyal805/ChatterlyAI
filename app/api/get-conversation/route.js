import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import {
  getAuthenticatedDbUser,
  isChatOwner,
  isValidObjectId,
} from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const convoId = searchParams.get("convoId");
    const limitParam = searchParams.get("limit");
    const beforeParam = searchParams.get("before");

    if (!isValidObjectId(convoId)) {
      return NextResponse.json(
        { error: "Invalid or missing convoId" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const currentUser = await getAuthenticatedDbUser(db, req);
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const chatDoc = await db
      .collection("chats")
      .findOne({ convoId: new ObjectId(convoId) });
    if (chatDoc && !isChatOwner(chatDoc, currentUser._id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const conversation = await db.collection("conversations").findOne({
      _id: new ObjectId(convoId),
    });

    if (!conversation || !conversation.messages?.length) {
      return NextResponse.json(
        { messages: [], hasMore: false, nextCursor: null, totalPairs: 0 },
        { status: 200 }
      );
    }

    const totalPairs = conversation.messages.length;
    const parsedLimit = limitParam ? parseInt(limitParam, 10) : NaN;
    const usePagination = Number.isInteger(parsedLimit) && parsedLimit > 0;
    const pageSize = usePagination ? Math.min(parsedLimit, 100) : totalPairs;

    const parsedBefore =
      beforeParam !== null && beforeParam !== ""
        ? parseInt(beforeParam, 10)
        : NaN;
    const endIdx =
      Number.isInteger(parsedBefore) && parsedBefore >= 0
        ? Math.min(parsedBefore, totalPairs)
        : totalPairs;
    const startIdx = usePagination ? Math.max(0, endIdx - pageSize) : 0;

    const selectedPairs = conversation.messages.slice(startIdx, endIdx);
    const hasMore = startIdx > 0;
    const nextCursor = hasMore ? startIdx : null;

    const uniqueIdMap = new Map();
    for (const pair of selectedPairs) {
      if (pair?.userMessageId) {
        uniqueIdMap.set(
          pair.userMessageId.toString(),
          new ObjectId(pair.userMessageId)
        );
      }
      if (pair?.aiResponseId) {
        uniqueIdMap.set(
          pair.aiResponseId.toString(),
          new ObjectId(pair.aiResponseId)
        );
      }
    }

    const allMessageDocs =
      uniqueIdMap.size > 0
        ? await db
            .collection("messages")
            .find({ _id: { $in: Array.from(uniqueIdMap.values()) } })
            .toArray()
        : [];

    const msgById = new Map(
      allMessageDocs.map((doc) => [doc._id.toString(), doc])
    );

    const messages = selectedPairs.map(
      ({ userMessageId, aiResponseId }) => {
        const userMsg = userMessageId
          ? msgById.get(userMessageId.toString())
          : null;
        const aiMsg = aiResponseId
          ? msgById.get(aiResponseId.toString())
          : null;

        return {
          user: {
            id: userMsg?._id?.toString() || null,
            text: userMsg?.text || "[Missing User Message]",
            senderName: userMsg?.senderName || "User",
            isImg: userMsg?.isImg ?? false,
            imageUrl: userMsg?.imageUrl ?? null,
            replyTo: userMsg?.replyTo ?? null,
            reactions: userMsg?.reactions ?? [],
          },
          ai: {
            id: aiMsg?._id?.toString() || null,
            text: aiMsg?.text || "[Missing AI Response]",
            isImg: aiMsg?.isImg ?? false,
            imageUrl: aiMsg?.imageUrl ?? null,
            replyTo: aiMsg?.replyTo ?? null,
            reactions: aiMsg?.reactions ?? [],
          },
        };
      }
    );

    return NextResponse.json(
      { messages, hasMore, nextCursor, totalPairs },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error fetching conversation:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

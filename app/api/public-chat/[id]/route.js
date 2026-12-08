import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { isValidObjectId } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { ObjectId } from "mongodb";

export async function GET(_req, { params }) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid share link" }, { status: 400 });
    }

    const { db } = await connectToDatabase();
    const convoObjId = new ObjectId(id);

    const chat = await db.collection("chats").findOne({
      convoId: convoObjId,
      isPublic: true,
    });

    if (!chat) {
      return NextResponse.json(
        { error: "Shared conversation not found or is private" },
        { status: 404 }
      );
    }

    if (chat.isFlagged) {
      return NextResponse.json(
        { error: "This shared conversation has been hidden due to safety reports." },
        { status: 403 }
      );
    }

    const conversation = await db
      .collection("conversations")
      .findOne({ _id: convoObjId });

    if (!conversation?.messages?.length) {
      return NextResponse.json({
        title: chat.name || "Shared Chat",
        updatedAt: chat.lastModified || null,
        messages: [],
      });
    }

    const idMap = new Map();
    for (const pair of conversation.messages) {
      if (pair?.userMessageId) {
        idMap.set(pair.userMessageId.toString(), new ObjectId(pair.userMessageId));
      }
      if (pair?.aiResponseId) {
        idMap.set(pair.aiResponseId.toString(), new ObjectId(pair.aiResponseId));
      }
    }

    const docs =
      idMap.size > 0
        ? await db
            .collection("messages")
            .find({ _id: { $in: Array.from(idMap.values()) } })
            .toArray()
        : [];
    const byId = new Map(docs.map((d) => [d._id.toString(), d]));

    const messages = conversation.messages.flatMap(
      ({ userMessageId, aiResponseId }) => {
        const u = userMessageId ? byId.get(userMessageId.toString()) : null;
        const a = aiResponseId ? byId.get(aiResponseId.toString()) : null;
        return [
          {
            id: u?._id?.toString() || null,
            role: "user",
            text: u?.text || "",
            isImg: u?.isImg ?? false,
            imageUrl: u?.imageUrl ?? null,
          },
          {
            id: a?._id?.toString() || null,
            role: "ai",
            text: a?.text || "",
            isImg: a?.isImg ?? false,
            imageUrl: a?.imageUrl ?? null,
          },
        ];
      }
    );

    return NextResponse.json({
      title: chat.name || "Shared Chat",
      updatedAt: chat.lastModified || null,
      messages,
    });
  } catch (error) {
    console.error("Public chat GET error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req, { params }) {
  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid share link" }, { status: 400 });
    }

    const ip = getClientIp(req);
    const { allowed } = await checkRateLimit(`report-share:${ip}:${id}`, 3, 3600);
    if (!allowed) {
      return NextResponse.json(
        { error: "Report already recorded recently." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const reason = String(body?.reason || "Inappropriate content").trim().slice(0, 300);

    const { db } = await connectToDatabase();
    const convoObjId = new ObjectId(id);
    const chat = await db.collection("chats").findOne({
      convoId: convoObjId,
      isPublic: true,
    });
    if (!chat) {
      return NextResponse.json({ error: "Shared chat not found" }, { status: 404 });
    }

    await db.collection("content_reports").updateOne(
      { convoId: id, reporterKey: ip },
      {
        $setOnInsert: {
          convoId: id,
          reporterKey: ip,
          reason,
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );

    const reportCount = await db
      .collection("content_reports")
      .countDocuments({ convoId: id });
    if (reportCount >= 3) {
      await db
        .collection("chats")
        .updateOne({ _id: chat._id }, { $set: { isFlagged: true } });
    }

    return NextResponse.json({
      success: true,
      message: "Thank you. Your report has been recorded.",
    });
  } catch (error) {
    console.error("Public chat report error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

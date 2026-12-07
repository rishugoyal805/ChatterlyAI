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

    const bookmarks = await db
      .collection("bookmarks")
      .find({ userEmail: user.email })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();

    return NextResponse.json({ bookmarks });
  } catch (error) {
    console.error("Get bookmarks error:", error);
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

    const { source, messageId, contextId, title, text, senderLabel } =
      await req.json();

    if (
      !["ai", "friend"].includes(source) ||
      !messageId ||
      !text ||
      typeof text !== "string"
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid bookmark payload" },
        { status: 400 }
      );
    }

    const msgIdStr = String(messageId);
    const existing = await db.collection("bookmarks").findOne({
      userEmail: user.email,
      source,
      messageId: msgIdStr,
    });

    if (existing) {
      await db.collection("bookmarks").deleteOne({ _id: existing._id });
      return NextResponse.json({ success: true, bookmarked: false });
    }

    const doc = {
      userEmail: user.email,
      source,
      messageId: msgIdStr,
      contextId: contextId ? String(contextId) : null,
      title:
        typeof title === "string" && title.trim()
          ? title.trim().slice(0, 120)
          : source === "ai"
            ? "AI Doubt"
            : "Friend Chat",
      senderLabel:
        typeof senderLabel === "string" && senderLabel.trim()
          ? senderLabel.trim().slice(0, 80)
          : "Message",
      text: text.slice(0, 8000),
      createdAt: new Date(),
    };

    const insertRes = await db.collection("bookmarks").insertOne(doc);
    return NextResponse.json({
      success: true,
      bookmarked: true,
      bookmark: { ...doc, _id: insertRes.insertedId },
    });
  } catch (error) {
    console.error("Toggle bookmark error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ success: false }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false }, { status: 400 });
    }

    await db.collection("bookmarks").deleteOne({
      _id: new ObjectId(id),
      userEmail: user.email,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete bookmark error:", error);
    return NextResponse.json({ success: false }, { status: 500 });
  }
}

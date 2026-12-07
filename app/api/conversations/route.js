import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser } from "@/lib/auth";

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const conversations = await db
      .collection("conversations")
      .aggregate([
        { $match: { userId: user._id.toString() } },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m-%d", date: "$timestamp" },
            },
            messages: { $push: "$$ROOT" },
          },
        },
        {
          $project: {
            _id: 0,
            date: "$_id",
            conversations: {
              $map: {
                input: "$messages",
                as: "message",
                in: {
                  id: { $toString: "$$message._id" },
                  title: { $substr: ["$$message.message", 0, 30] },
                  preview: "$$message.message",
                  createdAt: "$$message.timestamp",
                },
              },
            },
          },
        },
        { $sort: { date: -1 } },
      ])
      .toArray();

    const flattenedConversations = conversations.reduce((acc, day) => {
      return [...acc, ...day.conversations];
    }, []);

    return NextResponse.json({ conversations: flattenedConversations });
  } catch (error) {
    console.error("Get conversations error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser } from "@/lib/auth";

export async function GET(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const email = searchParams.get("email") || authUser.email;

    if (email !== authUser.email) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const { db } = await connectToDatabase();
    const user = await db.collection("users").findOne({ email });

    if (!user) {
      return NextResponse.json({ friends: [] });
    }

    const frndMap = {};
    if (Array.isArray(user.frnd_arr)) {
      user.frnd_arr.forEach((f) => {
        if (f && f.chatbox_id) {
          frndMap[f.chatbox_id.toString()] = {
            email: f.email,
            name: f.name || null,
            lastModified: f.lastModified || new Date(),
          };
        }
      });
    }

    const chatboxes = await db
      .collection("chatboxes")
      .find({ participants: email })
      .sort({ lastModified: -1 })
      .toArray();

    const friends = chatboxes.map((chat) => {
      const chatboxId = chat._id.toString();
      const friendEmail = chat.participants.find((p) => p !== email);
      const fromArr = frndMap[chatboxId];

      return {
        chatbox_id: chat._id,
        email: friendEmail,
        name: fromArr?.name || null,
        lastModified: fromArr?.lastModified || chat.lastModified,
        pinned: chat.pinned || false,
      };
    });

    return NextResponse.json({ friends });
  } catch (error) {
    console.error("Get friends error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

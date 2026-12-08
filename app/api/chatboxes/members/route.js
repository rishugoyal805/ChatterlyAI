import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const chatboxId = searchParams.get("chatboxId");
    if (!isValidObjectId(chatboxId)) {
      return NextResponse.json({ message: "Invalid chatboxId" }, { status: 400 });
    }

    const { db } = await connectToDatabase();
    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatboxId) });

    if (!chatbox) {
      return NextResponse.json({ message: "Chat not found" }, { status: 404 });
    }

    if (!isParticipant(chatbox, authUser.email)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const participants = Array.isArray(chatbox.participants)
      ? chatbox.participants
      : [];

    const lowerParticipants = participants.map((p) => String(p).toLowerCase());
    const userDocs = await db
      .collection("users")
      .find({
        email: {
          $in: [...participants, ...lowerParticipants],
        },
      })
      .project({ email: 1, name: 1, image: 1 })
      .toArray();

    const userMap = new Map();
    for (const u of userDocs) {
      if (u?.email) {
        userMap.set(u.email.toLowerCase(), u);
      }
    }

    const adminSet = new Set(
      (Array.isArray(chatbox.admins) ? chatbox.admins : []).map((a) =>
        String(a).toLowerCase()
      )
    );

    const members = participants.map((email) => {
      const info = userMap.get(String(email).toLowerCase());
      return {
        email,
        name: info?.name || email.split("@")[0],
        image: info?.image || null,
        isAdmin: adminSet.has(String(email).toLowerCase()),
      };
    });

    return NextResponse.json({
      members,
      isGroup: participants.length > 2 || Boolean(chatbox.isGroup),
      groupName: chatbox.groupName || null,
      inviteCode: chatbox.inviteCode || null,
      admins: Array.isArray(chatbox.admins) ? chatbox.admins : [],
    });
  } catch (error) {
    console.error("Get chatbox members error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

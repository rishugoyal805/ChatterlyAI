import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { chatboxId, messageId, optionId } = await req.json();
    if (!isValidObjectId(chatboxId) || !isValidObjectId(messageId) || !optionId) {
      return NextResponse.json(
        { success: false, message: "Invalid poll vote parameters" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatboxId) });
    if (!chatbox || !isParticipant(chatbox, authUser.email)) {
      return NextResponse.json({ success: false, message: "Forbidden" }, { status: 403 });
    }

    const msgObjId = new ObjectId(messageId);
    const msgDoc = await db.collection("frnd_msg").findOne({ _id: msgObjId });
    if (!msgDoc?.poll || !Array.isArray(msgDoc.poll.options)) {
      return NextResponse.json({ success: false, message: "Poll not found" }, { status: 404 });
    }

    const voter = authUser.email;
    const allowMultiple = Boolean(msgDoc.poll.allowMultiple);
    const nextOptions = msgDoc.poll.options.map((opt) => {
      const currentVotes = Array.isArray(opt.votes) ? opt.votes : [];
      const alreadyVoted = currentVotes.includes(voter);
      if (opt.id === optionId) {
        return {
          ...opt,
          votes: alreadyVoted
            ? currentVotes.filter((v) => v !== voter)
            : [...currentVotes, voter],
        };
      }
      if (!allowMultiple && alreadyVoted) {
        return {
          ...opt,
          votes: currentVotes.filter((v) => v !== voter),
        };
      }
      return opt;
    });

    const nextPoll = { ...msgDoc.poll, options: nextOptions };
    await db
      .collection("frnd_msg")
      .updateOne({ _id: msgObjId }, { $set: { poll: nextPoll } });

    return NextResponse.json({ success: true, poll: nextPoll });
  } catch (error) {
    console.error("Poll vote error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

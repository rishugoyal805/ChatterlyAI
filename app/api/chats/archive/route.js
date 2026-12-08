import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isValidObjectId } from "@/lib/auth";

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

    const { target, id, archive } = await req.json();
    if (!["ai", "friend"].includes(target) || !isValidObjectId(id) || typeof archive !== "boolean") {
      return NextResponse.json(
        { success: false, message: "Invalid archive request" },
        { status: 400 }
      );
    }

    const field = target === "ai" ? "archivedAiChatIds" : "archivedChatboxes";
    await db.collection("users").updateOne(
      { _id: user._id },
      archive ? { $addToSet: { [field]: id } } : { $pull: { [field]: id } }
    );

    return NextResponse.json({ success: true, archived: archive });
  } catch (error) {
    console.error("Archive chat error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

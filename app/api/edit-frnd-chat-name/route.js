import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isValidObjectId } from "@/lib/auth";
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

    const { userEmail, chatboxId, newName } = await req.json();

    if (userEmail && userEmail !== authUser.email) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const effectiveUserEmail = userEmail || authUser.email;

    if (!isValidObjectId(chatboxId) || !newName || typeof newName !== "string") {
      return NextResponse.json(
        { success: false, message: "Missing or invalid parameters." },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();

    const updateResult = await db.collection("users").updateOne(
      {
        email: effectiveUserEmail,
        "frnd_arr.chatbox_id": new ObjectId(chatboxId),
      },
      {
        $set: {
          "frnd_arr.$.name": newName.trim(),
          "frnd_arr.$.lastModified": new Date(),
        },
      }
    );

    if (updateResult.matchedCount === 0) {
      return NextResponse.json({
        success: false,
        message: "No matching friend found.",
      });
    }

    return NextResponse.json({
      success: true,
      message: "Friend name updated successfully.",
    });
  } catch (err) {
    console.error("Error updating friend name:", err);
    return NextResponse.json(
      { success: false, message: "Internal server error." },
      { status: 500 }
    );
  }
}

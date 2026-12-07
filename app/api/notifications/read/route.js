import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { notificationId } = body || {};

    const { db } = await connectToDatabase();
    const escaped = authUser.email
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matchEmail = { $regex: `^${escaped}$`, $options: "i" };

    if (notificationId && isValidObjectId(notificationId)) {
      await db.collection("notifications").updateOne(
        { _id: new ObjectId(notificationId), userEmail: matchEmail },
        { $set: { read: true } }
      );
    } else {
      await db
        .collection("notifications")
        .updateMany(
          { userEmail: matchEmail, read: false },
          { $set: { read: true } }
        );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Mark notifications read error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

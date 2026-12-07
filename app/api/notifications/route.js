import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser } from "@/lib/auth";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { db } = await connectToDatabase();
    const matchEmail = {
      $regex: `^${escapeRegex(authUser.email.trim())}$`,
      $options: "i",
    };

    const [notifications, pendingRequests] = await Promise.all([
      db
        .collection("notifications")
        .find({ userEmail: matchEmail })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray(),
      db
        .collection("friend_requests")
        .find({ toEmail: matchEmail, status: "pending" })
        .sort({ createdAt: -1 })
        .toArray(),
    ]);

    const unreadCount = notifications.filter((n) => !n.read).length;

    return NextResponse.json({
      notifications,
      pendingRequests,
      unreadCount,
    });
  } catch (error) {
    console.error("Get notifications error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

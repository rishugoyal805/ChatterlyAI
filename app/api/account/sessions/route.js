import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser } from "@/lib/auth";
import jwt from "jsonwebtoken";

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json({
      success: true,
      security: {
        emailVerified: Boolean(user.emailVerified),
        verifiedAt: user.verifiedAt || null,
        lastLoginAt: user.lastLoginAt || user.createdAt || null,
        tokenVersion: user.tokenVersion ?? 0,
      },
    });
  } catch (error) {
    console.error("Sessions GET error:", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const nextVersion = (user.tokenVersion ?? 0) + 1;
    await db.collection("users").updateOne(
      { _id: user._id },
      { $set: { tokenVersion: nextVersion, sessionsRevokedAt: new Date() } }
    );

    const res = NextResponse.json({
      success: true,
      tokenVersion: nextVersion,
      message: "All other sessions have been signed out. Please sign in again if prompted.",
    });

    if (process.env.JWT_SECRET) {
      const refreshed = jwt.sign(
        { id: user._id, email: user.email, tokenVersion: nextVersion },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
      );
      res.cookies.set("auth_token", refreshed, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        maxAge: 60 * 60 * 24 * 7,
        path: "/",
        domain: process.env.NODE_ENV === "production" ? undefined : "localhost",
      });
    }

    return res;
  } catch (error) {
    console.error("Sessions POST error:", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}

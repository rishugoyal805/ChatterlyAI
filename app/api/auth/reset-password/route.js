import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { validatePasswordStrength } from "@/lib/validation";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

export async function POST(req) {
  try {
    const { token, newPassword } = await req.json();

    if (!token || typeof token !== "string") {
      return NextResponse.json(
        { success: false, message: "Reset token is missing." },
        { status: 400 }
      );
    }

    if (!validatePasswordStrength(newPassword)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Password must be at least 8 characters and include an uppercase letter, a number, and a special character.",
        },
        { status: 400 }
      );
    }

    const tokenHash = crypto
      .createHash("sha256")
      .update(token.trim())
      .digest("hex");

    const { db } = await connectToDatabase();
    const record = await db.collection("password_resets").findOne({
      tokenHash,
      used: false,
      expiresAt: { $gt: new Date() },
    });

    if (!record) {
      return NextResponse.json(
        { success: false, message: "Reset link is invalid or has expired." },
        { status: 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await db.collection("users").updateOne(
      { email: record.email },
      { $set: { password: hashedPassword } }
    );

    await db.collection("password_resets").updateOne(
      { _id: record._id },
      { $set: { used: true, usedAt: new Date() } }
    );

    return NextResponse.json({
      success: true,
      message: "Password updated successfully. You can now sign in.",
    });
  } catch (error) {
    console.error("Reset password error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

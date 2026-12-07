import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { findUserByEmail, isValidEmail, normalizeEmail } from "@/lib/validation";
import crypto from "node:crypto";

export async function POST(req) {
  try {
    const { email } = await req.json();
    const cleanEmail = normalizeEmail(email);
    if (!isValidEmail(cleanEmail)) {
      return NextResponse.json(
        { success: false, message: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const { allowed } = await checkRateLimit(`forgot-pwd:${ip}:${cleanEmail}`, 5, 300);
    if (!allowed) {
      return NextResponse.json(
        { success: false, message: "Too many reset requests. Please try again later." },
        { status: 429 }
      );
    }

    const { db } = await connectToDatabase();
    const user = await findUserByEmail(db, cleanEmail);

    let devResetUrl = null;
    if (user) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);

      await db.collection("password_resets").insertOne({
        email: user.email,
        tokenHash,
        used: false,
        createdAt: now,
        expiresAt,
      });

      // Expose direct reset link only in non-production local environments
      if (process.env.NODE_ENV !== "production") {
        devResetUrl = `/reset-password?token=${rawToken}`;
      }
    }

    return NextResponse.json({
      success: true,
      message:
        "If an account exists for that email, password reset instructions have been prepared.",
      ...(devResetUrl ? { devResetUrl } : {}),
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

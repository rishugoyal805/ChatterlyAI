import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/mailer";
import crypto from "node:crypto";

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    if (user.emailVerified) {
      return NextResponse.json({
        success: true,
        alreadyVerified: true,
        message: "Your email is already verified.",
      });
    }

    const { allowed } = await checkRateLimit(`verify-email:${user.email}`, 4, 300);
    if (!allowed) {
      return NextResponse.json(
        { message: "Please wait a few minutes before requesting another verification link." },
        { status: 429 }
      );
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);

    await db.collection("email_verifications").insertOne({
      email: user.email,
      tokenHash,
      used: false,
      createdAt: now,
      expiresAt,
    });

    const origin = new URL(req.url).origin;
    const verifyUrl = `${origin}/api/auth/verify-email?token=${rawToken}`;

    const mailRes = await sendEmail({
      to: user.email,
      subject: "Verify your ChatterlyAI email",
      text: `Confirm your ChatterlyAI email (valid for 30 minutes): ${verifyUrl}`,
      html: `<p>Verify your ChatterlyAI email address:</p><p><a href="${verifyUrl}">Confirm Email</a></p>`,
    });

    return NextResponse.json({
      success: true,
      sent: Boolean(mailRes?.sent),
      message: mailRes?.sent
        ? "Verification link sent to your email."
        : "Verification link prepared (email provider unconfigured in this environment).",
      ...(process.env.NODE_ENV !== "production" ? { devVerifyUrl: verifyUrl } : {}),
    });
  } catch (error) {
    console.error("Verify email POST error:", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}

export async function GET(req) {
  try {
    const { searchParams, origin } = new URL(req.url);
    const token = searchParams.get("token");
    if (!token || typeof token !== "string") {
      return NextResponse.redirect(`${origin}/profile?verified=invalid`);
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const { db } = await connectToDatabase();

    const record = await db.collection("email_verifications").findOne({
      tokenHash,
      used: false,
      expiresAt: { $gt: new Date() },
    });

    if (!record) {
      return NextResponse.redirect(`${origin}/profile?verified=expired`);
    }

    await Promise.all([
      db
        .collection("users")
        .updateOne(
          { email: record.email },
          { $set: { emailVerified: true, verifiedAt: new Date() } }
        ),
      db
        .collection("email_verifications")
        .updateOne({ _id: record._id }, { $set: { used: true } }),
    ]);

    return NextResponse.redirect(`${origin}/profile?verified=1`);
  } catch (error) {
    console.error("Verify email GET error:", error);
    return NextResponse.json({ message: "Verification failed" }, { status: 500 });
  }
}

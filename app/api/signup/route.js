import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  findUserByEmail,
  isValidEmail,
  normalizeEmail,
  validatePasswordStrength,
} from "@/lib/validation";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export async function POST(req) {
  try {
    const ip = getClientIp(req);
    const { allowed } = await checkRateLimit(`rl:signup:${ip}`, 10, 60);
    if (!allowed) {
      return NextResponse.json(
        { message: "Too many signup attempts. Please try again shortly." },
        { status: 429 }
      );
    }

    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { message: "Email and password required" },
        { status: 400 }
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { message: "Please enter a valid email address" },
        { status: 400 }
      );
    }

    if (!validatePasswordStrength(password)) {
      return NextResponse.json(
        {
          message:
            "Password must be at least 8 characters and include an uppercase letter, a number, and a special character.",
        },
        { status: 400 }
      );
    }

    const normalizedEmail = normalizeEmail(email);
    const rawName = normalizedEmail.split("@")[0];
    const name = rawName.charAt(0).toUpperCase() + rawName.slice(1);

    const { db } = await connectToDatabase();

    const existingUser = await findUserByEmail(db, normalizedEmail);
    if (existingUser) {
      return NextResponse.json(
        { message: "Email already in use" },
        { status: 409 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await db.collection("users").insertOne({
      email: normalizedEmail,
      password: hashedPassword,
      createdAt: new Date(),
      lastLoginAt: new Date(),
      emailVerified: false,
      tokenVersion: 0,
      name,
      chats_arr: [],
      frnd_arr: [],
    });

    const token = jwt.sign(
      { id: result.insertedId, email: normalizedEmail, tokenVersion: 0 },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    return NextResponse.json({ token });
  } catch (error) {
    console.error("Signup error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser } from "@/lib/auth";
import { validatePasswordStrength } from "@/lib/validation";
import bcrypt from "bcryptjs";

export async function GET(req) {
  try {
    const authUser = await getAuthenticatedUser(req);

    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { db } = await connectToDatabase();
    const userDoc = await db
      .collection("users")
      .findOne({ email: authUser.email });

    if (!userDoc) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    const hasPassword = Boolean(userDoc.password);
    const { password: _password, ...user } = userDoc;

    return NextResponse.json({ user, hasPassword });
  } catch (err) {
    console.error("Profile GET error:", err);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PUT(req) {
  try {
    const authUser = await getAuthenticatedUser(req);

    if (!authUser?.email) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { name, oldPass, newPass } = body;

    const { db } = await connectToDatabase();
    const user = await db
      .collection("users")
      .findOne({ email: authUser.email });

    if (!user) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    const updates = {};

    if (typeof name === "string" && name.trim().length > 0) {
      updates.name = name.trim();
    }

    if (newPass) {
      if (user.password) {
        if (!oldPass) {
          return NextResponse.json(
            { message: "Old Password is required." },
            { status: 400 }
          );
        }

        const isOldCorrect = await bcrypt.compare(oldPass, user.password);
        if (!isOldCorrect) {
          return NextResponse.json(
            { message: "Old password is incorrect" },
            { status: 400 }
          );
        }
      }

      if (!validatePasswordStrength(newPass)) {
        return NextResponse.json(
          {
            message:
              "Password must be at least 8 characters and include an uppercase letter, a number, and a special character.",
          },
          { status: 400 }
        );
      }

      updates.password = await bcrypt.hash(newPass, 10);
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { message: "No changes provided" },
        { status: 400 }
      );
    }

    const result = await db
      .collection("users")
      .updateOne({ email: authUser.email }, { $set: updates });

    if (result.modifiedCount === 0) {
      return NextResponse.json({ message: "No changes made" }, { status: 400 });
    }

    return NextResponse.json({
      message: "Profile updated successfully",
      hasPassword: Boolean(updates.password || user.password),
    });
  } catch (error) {
    console.error("Profile update error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

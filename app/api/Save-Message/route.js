export const runtime = "nodejs";
export const maxDuration = 60;

import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser } from "@/lib/auth";
import cloudinary from "@/lib/cloudinary";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
      senderName,
      text,
      role,
      isImg = false,
      image = null,
      replyTo = null,
    } = await req.json();

    if (!senderName || !text || !role) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const { db } = await connectToDatabase();
    let imageUrl = null;

    if (isImg && image) {
      const uploadRes = await cloudinary.uploader.upload(image, {
        folder: "chat_images",
      });
      imageUrl = uploadRes.secure_url;
    }

    const result = await db.collection("messages").insertOne({
      senderName,
      text,
      role,
      isImg,
      imageUrl,
      timestamp: new Date(),
      ...(replyTo && typeof replyTo === "object" && replyTo.text
        ? {
            replyTo: {
              messageId: replyTo.messageId ? String(replyTo.messageId) : null,
              senderName: String(replyTo.senderName || "User"),
              text: String(replyTo.text).slice(0, 180),
            },
          }
        : {}),
    });

    return NextResponse.json({
      insertedId: result.insertedId,
      imageUrl,
    });
  } catch (error) {
    console.error("Error in /api/Save-Message:", error);
    return NextResponse.json(
      { error: error?.message || "Server error" },
      { status: 500 }
    );
  }
}

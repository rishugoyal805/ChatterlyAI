import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser } from "@/lib/auth";
import crypto from "node:crypto";

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json({
      modes: Array.isArray(user.customAiModes) ? user.customAiModes : [],
    });
  } catch (error) {
    console.error("Get custom AI modes error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { label, prefix } = await req.json();
    const cleanLabel = typeof label === "string" ? label.trim().slice(0, 32) : "";
    const cleanPrefix = typeof prefix === "string" ? prefix.trim().slice(0, 400) : "";

    if (!cleanLabel || !cleanPrefix) {
      return NextResponse.json(
        { success: false, message: "Mode name and instruction are required." },
        { status: 400 }
      );
    }

    const existing = Array.isArray(user.customAiModes) ? user.customAiModes : [];
    if (existing.length >= 10) {
      return NextResponse.json(
        { success: false, message: "You can save up to 10 custom AI modes." },
        { status: 400 }
      );
    }

    const mode = {
      id: `custom-${crypto.randomBytes(4).toString("hex")}`,
      label: cleanLabel,
      prefix: `[${cleanPrefix}]\n`,
      rawInstruction: cleanPrefix,
    };

    await db.collection("users").updateOne(
      { _id: user._id },
      { $push: { customAiModes: mode } }
    );

    return NextResponse.json({ success: true, mode });
  } catch (error) {
    console.error("Create custom AI mode error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ success: false }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ success: false }, { status: 400 });
    }

    await db.collection("users").updateOne(
      { _id: user._id },
      { $pull: { customAiModes: { id } } }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete custom AI mode error:", error);
    return NextResponse.json({ success: false }, { status: 500 });
  }
}

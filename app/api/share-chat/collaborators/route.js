import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isChatOwner, isValidObjectId } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const convoId = searchParams.get("convoId");
    if (!isValidObjectId(convoId)) {
      return NextResponse.json({ message: "Invalid convoId" }, { status: 400 });
    }

    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const chat = await db
      .collection("chats")
      .findOne({ convoId: new ObjectId(convoId) });
    if (!chat) {
      return NextResponse.json({ message: "Chat not found" }, { status: 404 });
    }

    if (!isChatOwner(chat, user._id)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const ownerIds = (Array.isArray(chat.owners) ? chat.owners : [])
      .filter((id) => isValidObjectId(String(id)))
      .map((id) => new ObjectId(String(id)));

    const ownerDocs =
      ownerIds.length > 0
        ? await db
            .collection("users")
            .find({ _id: { $in: ownerIds } })
            .project({ email: 1, name: 1 })
            .toArray()
        : [];

    const docMap = new Map(ownerDocs.map((u) => [u._id.toString(), u]));
    const collaborators = ownerIds.map((oid, idx) => {
      const idStr = oid.toString();
      const info = docMap.get(idStr);
      return {
        userId: idStr,
        email: info?.email || "Unknown",
        name: info?.name || info?.email?.split("@")[0] || "User",
        isPrimary: idx === 0,
        isSelf: idStr === user._id.toString(),
      };
    });

    return NextResponse.json({ collaborators });
  } catch (error) {
    console.error("Get collaborators error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { convoId, targetUserId } = await req.json();
    if (!isValidObjectId(convoId) || !isValidObjectId(targetUserId)) {
      return NextResponse.json(
        { success: false, message: "Invalid convoId or targetUserId" },
        { status: 400 }
      );
    }

    const chat = await db
      .collection("chats")
      .findOne({ convoId: new ObjectId(convoId) });
    if (!chat) {
      return NextResponse.json(
        { success: false, message: "Chat not found" },
        { status: 404 }
      );
    }

    if (!isChatOwner(chat, user._id)) {
      return NextResponse.json(
        { success: false, message: "Forbidden" },
        { status: 403 }
      );
    }

    const targetObjId = new ObjectId(targetUserId);
    if (String(chat.owners?.[0]) === String(targetObjId)) {
      return NextResponse.json(
        { success: false, message: "Cannot remove the primary owner." },
        { status: 400 }
      );
    }

    await db.collection("chats").updateOne(
      { _id: chat._id },
      { $pull: { owners: targetObjId } }
    );
    await db.collection("users").updateOne(
      { _id: targetObjId },
      { $pull: { chats_arr: chat._id } }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Remove collaborator error:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 }
    );
  }
}

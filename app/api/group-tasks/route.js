import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isParticipant, isValidObjectId } from "@/lib/auth";
import {
  getAgenticBackendUrl,
  getInternalSecretHeaders,
} from "@/lib/internal-auth";
import { ObjectId } from "mongodb";
import axios from "axios";

function fallbackExtractTasks(docs) {
  const keywords = /\b(todo|to-do|deadline|finish|submit|complete|assign|by\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow))\b/i;
  const results = [];
  for (const d of docs) {
    const txt = String(d.text || "").trim();
    if (txt && keywords.test(txt)) {
      results.push({
        title: txt.slice(0, 90),
        assignee: d.senderEmail ? String(d.senderEmail).split("@")[0] : "",
        dueDate: "",
      });
    }
  }
  return results.slice(-5);
}

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const chatboxId = searchParams.get("chatboxId");
    if (!isValidObjectId(chatboxId)) {
      return NextResponse.json({ message: "Invalid chatboxId" }, { status: 400 });
    }

    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatboxId) });
    if (!chatbox || !isParticipant(chatbox, user.email)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const tasks = await db
      .collection("group_tasks")
      .find({ chatboxId })
      .sort({ completed: 1, createdAt: -1 })
      .limit(50)
      .toArray();

    return NextResponse.json({
      success: true,
      tasks: tasks.map((t) => ({
        id: t._id.toString(),
        title: t.title,
        assignee: t.assignee || "",
        dueDate: t.dueDate || "",
        completed: Boolean(t.completed),
        createdBy: t.createdBy,
        createdAt: t.createdAt,
      })),
    });
  } catch (error) {
    console.error("Group tasks GET error:", error);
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

    const body = await req.json();
    const { chatboxId, action = "create", title = "", assignee = "", dueDate = "" } = body || {};
    if (!isValidObjectId(chatboxId)) {
      return NextResponse.json({ message: "Invalid chatboxId" }, { status: 400 });
    }

    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatboxId) });
    if (!chatbox || !isParticipant(chatbox, user.email)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    if (action === "extract") {
      const ids = (chatbox.messages || [])
        .slice(-25)
        .map((id) => {
          try {
            return id instanceof ObjectId ? id : new ObjectId(String(id));
          } catch {
            return null;
          }
        })
        .filter(Boolean);

      const docs = ids.length
        ? await db
            .collection("frnd_msg")
            .find({ _id: { $in: ids }, deleted: { $ne: true } })
            .sort({ timestamp: 1 })
            .toArray()
        : [];

      const transcript = docs
        .map((d) => `${String(d.senderEmail || "Member").split("@")[0]}: ${String(d.text || "").slice(0, 220)}`)
        .join("\n");

      let extracted = null;
      const agenticUrl = getAgenticBackendUrl();
      if (agenticUrl && transcript) {
        const prompt =
          'Extract concrete action items or deadlines from this chat ONLY as a valid JSON array of objects with keys "title" (string), "assignee" (string or empty), and "dueDate" (string or empty). If none, return [].\n\n' +
          transcript;
        try {
          const res = await axios.post(
            `${agenticUrl}/chat`,
            { user_id: user.email, message: prompt },
            { timeout: 22000, headers: getInternalSecretHeaders() }
          );
          const raw = String(res?.data?.response || "");
          const start = raw.indexOf("[");
          const end = raw.lastIndexOf("]");
          if (start !== -1 && end > start) {
            const parsed = JSON.parse(raw.slice(start, end + 1));
            if (Array.isArray(parsed)) {
              extracted = parsed
                .filter((x) => x?.title)
                .slice(0, 5)
                .map((x) => ({
                  title: String(x.title).trim().slice(0, 120),
                  assignee: String(x.assignee || "").trim().slice(0, 50),
                  dueDate: String(x.dueDate || "").trim().slice(0, 40),
                }));
            }
          }
        } catch {
          // Use deterministic fallback below
        }
      }

      const items = extracted || fallbackExtractTasks(docs);
      const inserted = [];
      for (const item of items) {
        const exists = await db
          .collection("group_tasks")
          .findOne({ chatboxId, title: item.title });
        if (exists) continue;
        const doc = {
          chatboxId,
          title: item.title,
          assignee: item.assignee,
          dueDate: item.dueDate,
          completed: false,
          createdBy: user.email,
          createdAt: new Date(),
        };
        const r = await db.collection("group_tasks").insertOne(doc);
        inserted.push({ id: r.insertedId.toString(), ...doc });
      }

      return NextResponse.json({
        success: true,
        added: inserted.length,
        tasks: inserted,
      });
    }

    const cleanTitle = String(title || "").trim().slice(0, 140);
    if (!cleanTitle) {
      return NextResponse.json({ message: "Task title is required" }, { status: 400 });
    }

    const doc = {
      chatboxId,
      title: cleanTitle,
      assignee: String(assignee || "").trim().slice(0, 60),
      dueDate: String(dueDate || "").trim().slice(0, 40),
      completed: false,
      createdBy: user.email,
      createdAt: new Date(),
    };
    const res = await db.collection("group_tasks").insertOne(doc);
    return NextResponse.json({
      success: true,
      task: { id: res.insertedId.toString(), ...doc },
    });
  } catch (error) {
    console.error("Group tasks POST error:", error);
    return NextResponse.json({ message: "Failed to save task" }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { taskId, chatboxId, completed } = await req.json();
    if (!isValidObjectId(taskId) || !isValidObjectId(chatboxId)) {
      return NextResponse.json({ message: "Invalid taskId or chatboxId" }, { status: 400 });
    }

    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatboxId) });
    if (!chatbox || !isParticipant(chatbox, user.email)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    await db.collection("group_tasks").updateOne(
      { _id: new ObjectId(taskId), chatboxId },
      { $set: { completed: Boolean(completed), updatedAt: new Date() } }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Group tasks PATCH error:", error);
    return NextResponse.json({ message: "Failed to update task" }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const taskId = searchParams.get("id");
    const chatboxId = searchParams.get("chatboxId");
    if (!isValidObjectId(taskId) || !isValidObjectId(chatboxId)) {
      return NextResponse.json({ message: "Invalid parameters" }, { status: 400 });
    }

    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(chatboxId) });
    if (!chatbox || !isParticipant(chatbox, user.email)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    await db
      .collection("group_tasks")
      .deleteOne({ _id: new ObjectId(taskId), chatboxId });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Group tasks DELETE error:", error);
    return NextResponse.json({ message: "Failed to delete task" }, { status: 500 });
  }
}

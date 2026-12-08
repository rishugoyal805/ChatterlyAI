import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isChatOwner, isValidObjectId } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { tokenizeForRag } from "@/lib/study-doc-rag";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope");
    const convoId = searchParams.get("convoId");
    const fileName = searchParams.get("fileName");
    const pageParam = searchParams.get("page");

    if (scope === "all") {
      const allDocs = await db
        .collection("study_docs")
        .find({ userEmail: user.email })
        .sort({ createdAt: -1 })
        .limit(40)
        .toArray();
      const seenNames = new Set();
      const uniqueDocs = [];
      for (const d of allDocs) {
        if (!seenNames.has(d.fileName)) {
          seenNames.add(d.fileName);
          uniqueDocs.push({
            id: d._id.toString(),
            convoId: d.convoId,
            fileName: d.fileName,
            pageCount: d.pageCount,
            createdAt: d.createdAt,
          });
        }
        if (uniqueDocs.length >= 15) break;
      }
      return NextResponse.json({ success: true, docs: uniqueDocs });
    }

    if (!isValidObjectId(convoId)) {
      return NextResponse.json({ message: "Invalid convoId" }, { status: 400 });
    }

    const chat = await db
      .collection("chats")
      .findOne({ convoId: new ObjectId(convoId) });
    if (chat && !isChatOwner(chat, user._id)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    // Specific page excerpt lookup for citation click
    if (fileName && pageParam) {
      const pageNum = parseInt(pageParam, 10);
      const chunk = await db.collection("study_doc_chunks").findOne({
        convoId,
        fileName,
        pageNumber: pageNum,
      });
      return NextResponse.json({
        success: true,
        excerpt: chunk ? { fileName: chunk.fileName, pageNumber: chunk.pageNumber, text: chunk.text } : null,
      });
    }

    const docs = await db
      .collection("study_docs")
      .find({ convoId })
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({
      success: true,
      docs: docs.map((d) => ({
        id: d._id.toString(),
        fileName: d.fileName,
        pageCount: d.pageCount,
        createdAt: d.createdAt,
      })),
    });
  } catch (error) {
    console.error("Study docs GET error:", error);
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

    const { allowed } = await checkRateLimit(`study-docs:${user.email}`, 12, 300);
    if (!allowed) {
      return NextResponse.json(
        { message: "Upload limit reached briefly. Try again in a minute." },
        { status: 429 }
      );
    }

    const { convoId, fileName, pages, reuseDocId } = await req.json();
    if (!isValidObjectId(convoId)) {
      return NextResponse.json({ message: "Invalid convoId." }, { status: 400 });
    }

    const chat = await db
      .collection("chats")
      .findOne({ convoId: new ObjectId(convoId) });
    if (chat && !isChatOwner(chat, user._id)) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const existingCount = await db.collection("study_docs").countDocuments({ convoId });
    if (existingCount >= 5) {
      return NextResponse.json(
        { message: "Maximum 5 study documents per conversation (remove one first)." },
        { status: 400 }
      );
    }

    if (reuseDocId && isValidObjectId(String(reuseDocId))) {
      const sourceDoc = await db.collection("study_docs").findOne({
        _id: new ObjectId(String(reuseDocId)),
        userEmail: user.email,
      });
      if (!sourceDoc) {
        return NextResponse.json({ message: "Source document not found." }, { status: 404 });
      }
      const alreadyLinked = await db.collection("study_docs").findOne({
        convoId,
        fileName: sourceDoc.fileName,
      });
      if (alreadyLinked) {
        return NextResponse.json({
          success: true,
          alreadyAttached: true,
          doc: {
            id: alreadyLinked._id.toString(),
            fileName: alreadyLinked.fileName,
            pageCount: alreadyLinked.pageCount,
          },
        });
      }
      const sourceChunks = await db
        .collection("study_doc_chunks")
        .find({ docId: sourceDoc._id })
        .sort({ pageNumber: 1 })
        .toArray();
      const newDocRes = await db.collection("study_docs").insertOne({
        convoId,
        userEmail: user.email,
        fileName: sourceDoc.fileName,
        pageCount: sourceDoc.pageCount,
        createdAt: new Date(),
      });
      if (sourceChunks.length > 0) {
        await db.collection("study_doc_chunks").insertMany(
          sourceChunks.map((c) => ({
            docId: newDocRes.insertedId,
            convoId,
            userEmail: user.email,
            fileName: c.fileName,
            pageNumber: c.pageNumber,
            text: c.text,
            tokens: c.tokens || tokenizeForRag(c.text).slice(0, 400),
            createdAt: new Date(),
          }))
        );
      }
      return NextResponse.json({
        success: true,
        doc: {
          id: newDocRes.insertedId.toString(),
          fileName: sourceDoc.fileName,
          pageCount: sourceDoc.pageCount,
        },
      });
    }

    if (!fileName || !Array.isArray(pages) || pages.length === 0) {
      return NextResponse.json(
        { message: "Invalid document payload or empty pages." },
        { status: 400 }
      );
    }

    const cleanFileName = String(fileName).trim().slice(0, 120);
    const boundedPages = pages
      .slice(0, 60)
      .map((p, idx) => ({
        pageNumber: Number.isInteger(p?.pageNumber) ? p.pageNumber : idx + 1,
        text: String(p?.text || "").trim().slice(0, 4000),
      }))
      .filter((p) => p.text.length > 0);

    if (boundedPages.length === 0) {
      return NextResponse.json({ message: "No readable text found." }, { status: 400 });
    }

    const docRes = await db.collection("study_docs").insertOne({
      convoId,
      userEmail: user.email,
      fileName: cleanFileName,
      pageCount: boundedPages.length,
      createdAt: new Date(),
    });

    const chunkDocs = boundedPages.map((p) => ({
      docId: docRes.insertedId,
      convoId,
      userEmail: user.email,
      fileName: cleanFileName,
      pageNumber: p.pageNumber,
      text: p.text,
      tokens: tokenizeForRag(p.text).slice(0, 400),
      createdAt: new Date(),
    }));

    await db.collection("study_doc_chunks").insertMany(chunkDocs);

    return NextResponse.json({
      success: true,
      doc: {
        id: docRes.insertedId.toString(),
        fileName: cleanFileName,
        pageCount: boundedPages.length,
      },
    });
  } catch (error) {
    console.error("Study docs POST error:", error);
    return NextResponse.json({ message: "Failed to save study document" }, { status: 500 });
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
    const docId = searchParams.get("id");
    if (!isValidObjectId(docId)) {
      return NextResponse.json({ message: "Invalid document id" }, { status: 400 });
    }

    const doc = await db.collection("study_docs").findOne({ _id: new ObjectId(docId) });
    if (!doc) {
      return NextResponse.json({ message: "Document not found" }, { status: 404 });
    }

    const chat = isValidObjectId(doc.convoId)
      ? await db.collection("chats").findOne({ convoId: new ObjectId(doc.convoId) })
      : null;
    if (doc.userEmail !== user.email && !(chat && isChatOwner(chat, user._id))) {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    await Promise.all([
      db.collection("study_docs").deleteOne({ _id: doc._id }),
      db.collection("study_doc_chunks").deleteMany({ docId: doc._id }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Study docs DELETE error:", error);
    return NextResponse.json({ message: "Failed to remove document" }, { status: 500 });
  }
}

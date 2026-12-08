import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedDbUser, isChatOwner, isValidObjectId } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  buildConversationHistory,
  buildUserContextPayload,
} from "@/lib/ai-context";
import {
  getAgenticBackendUrl,
  getInternalSecretHeaders,
} from "@/lib/internal-auth";
import {
  formatDocumentContextForPrompt,
  rankRelevantChunks,
} from "@/lib/study-doc-rag";
import { ObjectId } from "mongodb";

export async function GET(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }

    const agenticUrl = getAgenticBackendUrl();
    if (!agenticUrl) {
      return NextResponse.json({ ok: false, configured: false }, { status: 503 });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(`${agenticUrl}/ping`, {
        method: "GET",
        headers: getInternalSecretHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timer);
      return NextResponse.json({ ok: res.ok, waking: !res.ok });
    } catch {
      clearTimeout(timer);
      return NextResponse.json({ ok: false, waking: true });
    }
  } catch {
    return NextResponse.json({ ok: false, waking: true });
  }
}

export async function POST(req) {
  try {
    const { db } = await connectToDatabase();
    const user = await getAuthenticatedDbUser(db, req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { allowed } = await checkRateLimit(`ask-ai:${user.email}`, 25, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many AI requests. Please wait a minute and try again." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const rawMessage = typeof body?.message === "string" ? body.message : "";
    const promptText =
      typeof body?.promptText === "string" ? body.promptText : rawMessage;
    const convoId =
      typeof body?.convoId === "string" && body.convoId.trim()
        ? body.convoId.trim()
        : typeof body?.conversation_id === "string" && body.conversation_id.trim()
          ? body.conversation_id.trim()
          : "Temporary Chat";

    if (!rawMessage.trim()) {
      return NextResponse.json(
        { error: "Message cannot be empty" },
        { status: 400 }
      );
    }

    const agenticUrl = getAgenticBackendUrl();
    if (!agenticUrl) {
      return NextResponse.json(
        { error: "Agentic backend URL is not configured" },
        { status: 500 }
      );
    }

    // Enrich with authoritative DB chat/bookmark metadata if needed
    let dbChat = null;
    if (isValidObjectId(convoId)) {
      dbChat = await db
        .collection("chats")
        .findOne({ convoId: new ObjectId(convoId) });
      if (dbChat && !isChatOwner(dbChat, user._id)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    let recentNotes = Array.isArray(body?.user_context?.recent_notes)
      ? body.user_context.recent_notes
      : [];
    if (recentNotes.length === 0) {
      const bookmarks = await db
        .collection("bookmarks")
        .find(
          { userEmail: { $in: [...new Set([user.email, user.email.toLowerCase()])] } },
          { projection: { text: 1 } }
        )
        .sort({ createdAt: -1 })
        .limit(3)
        .toArray();
      recentNotes = bookmarks.map((b) => b?.text).filter(Boolean);
    }

    const normalizedHistory = Array.isArray(body?.history)
      ? buildConversationHistory(body.history, { currentPrompt: promptText })
      : [];

    // Retrieve relevant uploaded study PDF/note chunks (zero paid vector DB)
    let finalMessage = rawMessage;
    if (isValidObjectId(convoId)) {
      const docChunks = await db
        .collection("study_doc_chunks")
        .find({ convoId })
        .limit(250)
        .toArray();
      if (docChunks.length > 0) {
        const topChunks = rankRelevantChunks(docChunks, promptText, 4);
        const docPromptBlock = formatDocumentContextForPrompt(topChunks);
        if (docPromptBlock) {
          finalMessage = `${docPromptBlock}\n\nUSER QUESTION:\n${finalMessage}`;
        }
      }
    }

    const crewMode = body?.crewMode;
    if (crewMode === "debate") {
      finalMessage =
        "[MULTI-AGENT DEBATE MODE]\nAnalyze the user's question from two distinct expert perspectives and then synthesize a final recommendation. Format clearly using Markdown headings:\n" +
        "### Perspective A — Architect / Strategist\n(2-4 concise points)\n\n" +
        "### Perspective B — Reviewer / Critic\n(2-4 concise counter-points or risks)\n\n" +
        "### Final Synthesis\n(Balanced conclusion & concrete recommendation)\n\n" +
        finalMessage;
    } else if (crewMode === "interview") {
      finalMessage =
        "[MOCK INTERVIEW COACH MODE]\nConduct an interactive technical/behavioral interview. Evaluate the user's last response if provided (strengths + gaps), then ask ONE focused follow-up interview question. Keep feedback structured and encouraging.\n\n" +
        finalMessage;
    }

    const user_context = buildUserContextPayload({
      name: body?.user_context?.name || user.name || user.email,
      preferredMode: body?.user_context?.preferred_mode || "General",
      chatTitle:
        dbChat?.name ||
        body?.user_context?.chat_title ||
        (convoId === "Temporary Chat" ? "Temporary Chat" : ""),
      tags: Array.isArray(dbChat?.tags)
        ? dbChat.tags
        : Array.isArray(body?.user_context?.tags)
          ? body.user_context.tags
          : [],
      recentNotes,
    });

    const upstreamPayload = {
      user_id: user.email,
      message: finalMessage,
      conversation_id: convoId,
      history: normalizedHistory,
      user_context,
    };

    const headers = {
      "Content-Type": "application/json",
      ...getInternalSecretHeaders(),
    };

    // Try real SSE streaming endpoint first; seamlessly fall back to /chat if 404/405
    let upstreamRes = await fetch(`${agenticUrl}/chat/stream`, {
      method: "POST",
      headers,
      signal: req.signal,
      body: JSON.stringify(upstreamPayload),
    });

    if (upstreamRes.status === 404 || upstreamRes.status === 405) {
      upstreamRes = await fetch(`${agenticUrl}/chat`, {
        method: "POST",
        headers,
        signal: req.signal,
        body: JSON.stringify(upstreamPayload),
      });
    }

    if (!upstreamRes.ok) {
      const errText = await upstreamRes.text().catch(() => "");
      return NextResponse.json(
        {
          error: errText || `AI backend returned ${upstreamRes.status}`,
        },
        { status: upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502 }
      );
    }

    const contentType = upstreamRes.headers.get("content-type") || "";
    if (contentType.includes("text/event-stream") && upstreamRes.body) {
      return new Response(upstreamRes.body, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const data = await upstreamRes.json();
    return NextResponse.json(data);
  } catch (error) {
    if (error?.name === "AbortError") {
      return NextResponse.json({ aborted: true }, { status: 499 });
    }
    console.error("Ask AI proxy error:", error?.message || error);
    return NextResponse.json(
      { error: "Failed to reach AI backend" },
      { status: 502 }
    );
  }
}

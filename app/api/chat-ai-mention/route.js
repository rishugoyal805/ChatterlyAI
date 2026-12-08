import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getAuthenticatedUser, isParticipant, isValidObjectId } from "@/lib/auth";
import { checkDirectChatBlockState } from "@/lib/block-utils";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  buildConversationHistory,
  buildUserContextPayload,
} from "@/lib/ai-context";
import {
  getAgenticBackendUrl,
  getInternalSecretHeaders,
} from "@/lib/internal-auth";
import { ObjectId } from "mongodb";
import axios from "axios";

export async function POST(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { allowed } = await checkRateLimit(
      `chat-ai-mention:${authUser.email}`,
      20,
      60
    );
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many @AI requests. Please wait a minute before trying again." },
        { status: 429 }
      );
    }

    const {
      roomId,
      prompt,
      replyTo = null,
      replaceMessageId = null,
    } = await req.json();

    if (
      !isValidObjectId(roomId) ||
      !prompt ||
      typeof prompt !== "string" ||
      !prompt.trim()
    ) {
      return NextResponse.json(
        { error: "Missing or invalid roomId/prompt" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const chatbox = await db
      .collection("chatboxes")
      .findOne({ _id: new ObjectId(roomId) });

    if (!chatbox) {
      return NextResponse.json({ error: "Chatbox not found" }, { status: 404 });
    }

    if (!isParticipant(chatbox, authUser.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const blockState = await checkDirectChatBlockState(db, chatbox, authUser.email);
    if (blockState.isBlocked) {
      return NextResponse.json(
        {
          error: blockState.blockedByMe
            ? "You have blocked this user. Unblock to use @AI here."
            : "You cannot send @AI messages to this conversation.",
        },
        { status: 403 }
      );
    }

    const agenticUrl = getAgenticBackendUrl();
    if (!agenticUrl) {
      return NextResponse.json(
        { error: "Agentic backend URL not configured" },
        { status: 500 }
      );
    }

    const sanitizedReply =
      replyTo && typeof replyTo === "object" && replyTo.text
        ? {
            messageId: replyTo.messageId ? String(replyTo.messageId) : null,
            senderName: String(replyTo.senderName || "User"),
            text: String(replyTo.text).slice(0, 180),
          }
        : null;

    const rawMessageIds = Array.isArray(chatbox.messages) ? chatbox.messages : [];
    let scopedMessageIds = rawMessageIds;
    if (replaceMessageId && isValidObjectId(String(replaceMessageId))) {
      const replaceIdx = rawMessageIds.findIndex(
        (mId) => mId?.toString() === String(replaceMessageId)
      );
      if (replaceIdx >= 0) {
        scopedMessageIds = rawMessageIds.slice(0, replaceIdx);
      }
    }
    const recentIds = scopedMessageIds.slice(-14).filter(Boolean);
    const recentObjectIds = recentIds
      .map((id) => {
        try {
          return id instanceof ObjectId ? id : new ObjectId(String(id));
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    const historyDocsRaw = recentObjectIds.length
      ? await db
          .collection("frnd_msg")
          .find({ _id: { $in: recentObjectIds } })
          .toArray()
      : [];

    const docById = new Map(
      historyDocsRaw.map((doc) => [doc._id.toString(), doc])
    );
    const orderedHistoryDocs = recentObjectIds
      .map((id) => docById.get(id.toString()))
      .filter(Boolean);

    const participantEmails = [
      ...new Set(
        [
          authUser.email,
          ...orderedHistoryDocs
            .map((d) => d.senderEmail)
            .filter((e) => e && e !== "AI"),
        ]
          .map((e) => String(e).trim())
          .filter(Boolean)
      ),
    ];

    const [userProfiles, userBookmarks] = await Promise.all([
      participantEmails.length
        ? db
            .collection("users")
            .find(
              {
                email: {
                  $in: [
                    ...new Set(
                      participantEmails.flatMap((e) => [e, e.toLowerCase()])
                    ),
                  ],
                },
              },
              { projection: { email: 1, name: 1 } }
            )
            .toArray()
        : Promise.resolve([]),
      db
        .collection("bookmarks")
        .find(
          {
            userEmail: {
              $in: [...new Set([authUser.email, authUser.email.toLowerCase()])],
            },
          },
          { projection: { text: 1 } }
        )
        .sort({ createdAt: -1 })
        .limit(3)
        .toArray(),
    ]);

    const nameByEmail = {};
    for (const profile of userProfiles) {
      if (profile?.email && profile?.name) {
        nameByEmail[String(profile.email).trim().toLowerCase()] = String(
          profile.name
        ).trim();
      }
    }

    const callerName =
      nameByEmail[String(authUser.email).trim().toLowerCase()] ||
      authUser.name ||
      authUser.email;

    const history = buildConversationHistory(orderedHistoryDocs, {
      limit: 12,
      currentPrompt: prompt.trim(),
      nameByEmail,
    });

    const user_context = buildUserContextPayload({
      name: callerName,
      preferredMode: chatbox.isGroup
        ? "Group Chat Assistant"
        : "Friend Chat Assistant",
      chatTitle: chatbox.isGroup
        ? chatbox.groupName || "Group Chat"
        : "Friend Chat",
      tags: chatbox.isGroup ? ["group-chat"] : ["friend-chat"],
      recentNotes: userBookmarks.map((b) => b?.text).filter(Boolean),
    });

    const contextualMessage = sanitizedReply
      ? `Context (replying to ${sanitizedReply.senderName}): "${sanitizedReply.text}"\n\n${prompt.trim()}`
      : prompt.trim();

    const endpoint = `${agenticUrl}/chat`;
    const payload = {
      user_id: authUser.email,
      message: contextualMessage,
      conversation_id: roomId,
      history,
      user_context,
    };

    const requestOpts = {
      timeout: 45000,
      headers: getInternalSecretHeaders(),
    };

    let aiRes;
    try {
      aiRes = await axios.post(endpoint, payload, requestOpts);
    } catch (err) {
      if (err?.code === "ECONNRESET") {
        await new Promise((r) => setTimeout(r, 1500));
        aiRes = await axios.post(endpoint, payload, requestOpts);
      } else {
        throw err;
      }
    }

    const aiText =
      aiRes?.data?.response ||
      aiRes?.data?.answer ||
      aiRes?.data?.message ||
      "Unexpected response format.";

    if (replaceMessageId && isValidObjectId(String(replaceMessageId))) {
      const replaceObjId = new ObjectId(String(replaceMessageId));
      const inChatbox = (chatbox.messages || []).some(
        (mId) => mId?.toString() === replaceObjId.toString()
      );
      if (inChatbox) {
        const existingAiMsg = await db.collection("frnd_msg").findOne({
          _id: replaceObjId,
          $or: [{ isAI: true }, { senderEmail: "AI" }],
        });

        if (existingAiMsg) {
          const updatedFields = {
            text: aiText,
            timestamp: new Date(),
            ...(sanitizedReply ? { replyTo: sanitizedReply } : {}),
          };
          await db
            .collection("frnd_msg")
            .updateOne({ _id: replaceObjId }, { $set: updatedFields });
          await db
            .collection("chatboxes")
            .updateOne(
              { _id: new ObjectId(roomId) },
              { $set: { lastModified: new Date() } }
            );

          return NextResponse.json({
            success: true,
            replaced: true,
            message: {
              ...existingAiMsg,
              ...updatedFields,
              _id: existingAiMsg._id.toString(),
            },
          });
        }
      }
    }

    const messageDoc = {
      _id: new ObjectId(),
      senderEmail: "AI",
      isAI: true,
      requestedBy: authUser.email,
      text: aiText,
      timestamp: new Date(),
      readBy: [authUser.email],
      ...(sanitizedReply ? { replyTo: sanitizedReply } : {}),
    };

    await db.collection("frnd_msg").insertOne(messageDoc);

    await db.collection("chatboxes").updateOne(
      { _id: new ObjectId(roomId) },
      {
        $push: { messages: messageDoc._id },
        $set: { lastModified: new Date() },
      }
    );

    return NextResponse.json({
      success: true,
      replaced: false,
      message: {
        ...messageDoc,
        _id: messageDoc._id.toString(),
      },
    });
  } catch (error) {
    console.error(
      "Chat AI mention error:",
      error?.response?.data || error?.message || error
    );
    return NextResponse.json(
      { error: "Failed to get AI response" },
      { status: 500 }
    );
  }
}

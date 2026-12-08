import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { connectToDatabase } from "@/lib/mongodb";
import {
  getAuthenticatedDbUser,
  isChatOwner,
  isValidObjectId,
} from "@/lib/auth";
import {
  getAgenticBackendUrl,
  getInternalSecretHeaders,
} from "@/lib/internal-auth";
import axios from "axios";

export async function POST(req) {
  try {
    const { convoId, userMessageId, aiResponseId } = await req.json();

    if (
      !isValidObjectId(convoId) ||
      !isValidObjectId(userMessageId) ||
      !isValidObjectId(aiResponseId)
    ) {
      return NextResponse.json(
        { error: "Missing or invalid required fields" },
        { status: 400 }
      );
    }

    const { db } = await connectToDatabase();
    const currentUser = await getAuthenticatedDbUser(db, req);
    if (!currentUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const chatDoc = await db
      .collection("chats")
      .findOne({ convoId: new ObjectId(convoId) });
    if (chatDoc && !isChatOwner(chatDoc, currentUser._id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updateResult = await db.collection("conversations").updateOne(
      { _id: new ObjectId(convoId) },
      {
        $push: {
          messages: {
            userMessageId: new ObjectId(userMessageId),
            aiResponseId: new ObjectId(aiResponseId),
          },
        },
      },
      { upsert: true }
    );

    const conversation = await db
      .collection("conversations")
      .findOne({ _id: new ObjectId(convoId) });

    const agenticBackendUrl = getAgenticBackendUrl();

    if (conversation?.messages?.length === 1 && agenticBackendUrl) {
      const messagesCollection = db.collection("messages");

      const userMessage = await messagesCollection.findOne({
        _id: new ObjectId(userMessageId),
      });
      const aiResponse = await messagesCollection.findOne({
        _id: new ObjectId(aiResponseId),
      });

      const summaryInput =
        `Please Generate a title of max 3 words only and return it to me in json format like title:"<title>" D not generate or return anything else i dont need any resposne only 3 words nothing else. I repeat: minimum 2 words, maximum 3. Based on: ${
          userMessage?.text || ""
        } ${aiResponse?.text || ""}`.trim();

      try {
        const headers = getInternalSecretHeaders();
        let renameRes;
        const callTitleEndpoint = async () => {
          try {
            return await axios.post(
              `${agenticBackendUrl}/generate-title`,
              {
                user_message: userMessage?.text || "",
                ai_response: aiResponse?.text || "",
              },
              { timeout: 15000, headers }
            );
          } catch (err) {
            const st = err?.response?.status;
            if (st === 404 || st === 405) {
              return await axios.post(
                `${agenticBackendUrl}/chat`,
                { user_id: "Name Maker", message: summaryInput },
                { timeout: 15000, headers }
              );
            }
            throw err;
          }
        };

        try {
          renameRes = await callTitleEndpoint();
        } catch (err) {
          if (err.code === "ECONNRESET") {
            console.warn("ECONNRESET, retrying in 2s...");
            await new Promise((res) => setTimeout(res, 2000));
            renameRes = await callTitleEndpoint();
          } else {
            throw err;
          }
        }

        const directTitle =
          typeof renameRes.data?.title === "string"
            ? renameRes.data.title.trim().slice(0, 40)
            : "";
        const raw = renameRes.data?.response;
        const match = raw?.match(/"title"\s*:\s*"([^"]{2,35}?)"/i);
        const title = directTitle || match?.[1] || "Untitled Chat";

        if (title) {
          await db.collection("chats").updateOne(
            { convoId: new ObjectId(convoId) },
            {
              $set: {
                name: title,
                lastModified: new Date(),
              },
            }
          );
        }
      } catch (err) {
        console.error("Failed to rename chat:", err.message || err);
      }
    }

    return NextResponse.json({
      success: true,
      modifiedCount: updateResult.modifiedCount,
    });
  } catch (error) {
    console.error("Error adding message pair:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

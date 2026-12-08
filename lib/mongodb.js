import { MongoClient } from "mongodb";

export async function connectToDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("Please add your MongoDB URI to .env.local");
  }

  if (!global._mongoClientPromise) {
    const client = new MongoClient(uri);
    global._mongoClientPromise = client.connect();
  }

  const client = await global._mongoClientPromise;
  const db = client.db(process.env.MONGODB_DB);
  return { client, db };
}

/**
 * Ensures core MongoDB indexes exist (idempotent).
 */
export async function ensureIndexes(db) {
  const specs = [
    { collection: "users", key: { email: 1 }, options: { unique: true, name: "idx_users_email" } },
    { collection: "chats", key: { convoId: 1 }, options: { name: "idx_chats_convoId" } },
    { collection: "chats", key: { owners: 1 }, options: { name: "idx_chats_owners" } },
    { collection: "chatboxes", key: { participants: 1 }, options: { name: "idx_chatboxes_participants" } },
    { collection: "chatboxes", key: { lastModified: -1 }, options: { name: "idx_chatboxes_lastModified" } },
    { collection: "friend_requests", key: { toEmail: 1, status: 1 }, options: { name: "idx_friend_requests_to_status" } },
    { collection: "friend_requests", key: { fromEmail: 1, status: 1 }, options: { name: "idx_friend_requests_from_status" } },
    { collection: "notifications", key: { userEmail: 1, createdAt: -1 }, options: { name: "idx_notifications_user_created" } },
    { collection: "messages", key: { text: "text" }, options: { name: "idx_messages_text" } },
    { collection: "frnd_msg", key: { text: "text" }, options: { name: "idx_frnd_msg_text" } },
    { collection: "bookmarks", key: { userEmail: 1, createdAt: -1 }, options: { name: "idx_bookmarks_user_created" } },
    { collection: "password_resets", key: { expiresAt: 1 }, options: { expireAfterSeconds: 0, name: "idx_password_resets_ttl" } },
    { collection: "email_verifications", key: { expiresAt: 1 }, options: { expireAfterSeconds: 0, name: "idx_email_verifications_ttl" } },
    { collection: "study_docs", key: { convoId: 1, userEmail: 1, createdAt: -1 }, options: { name: "idx_study_docs_convo_user" } },
    { collection: "study_doc_chunks", key: { docId: 1, pageNumber: 1 }, options: { name: "idx_study_chunks_doc_page" } },
    { collection: "study_doc_chunks", key: { convoId: 1, userEmail: 1 }, options: { name: "idx_study_chunks_convo_user" } },
    { collection: "study_decks", key: { userEmail: 1, nextReviewAt: 1 }, options: { name: "idx_study_decks_user_due" } },
    { collection: "group_tasks", key: { chatboxId: 1, createdAt: -1 }, options: { name: "idx_group_tasks_chatbox" } },
    { collection: "content_reports", key: { convoId: 1, reporterKey: 1 }, options: { name: "idx_content_reports_convo" } },
    { collection: "interview_scores", key: { userEmail: 1, createdAt: -1 }, options: { name: "idx_interview_scores_user" } },
  ];

  const results = [];
  for (const spec of specs) {
    try {
      const name = await db.collection(spec.collection).createIndex(spec.key, spec.options);
      results.push({ collection: spec.collection, name, status: "ok" });
    } catch (err) {
      results.push({ collection: spec.collection, name: spec.options.name, status: "warning", message: err.message });
    }
  }
  return results;
}

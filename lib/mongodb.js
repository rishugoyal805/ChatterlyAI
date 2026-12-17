import { MongoClient } from "mongodb";

const DOH_ENDPOINTS = [
  "https://dns.google/resolve",
  "https://cloudflare-dns.com/dns-query",
];

function isSrvDnsError(err) {
  const msg = String(err?.message || "");
  const code = String(err?.code || "");
  return (
    /querySrv|queryTxt/i.test(msg) ||
    ["ECONNREFUSED", "ETIMEOUT", "EREFUSED", "ENOTFOUND", "ESERVFAIL", "ENODATA"].includes(
      code
    )
  );
}

/**
 * Builds a direct `mongodb://host1:port,host2:port,...` URI from DNS-over-HTTPS
 * SRV + TXT answers while preserving credentials, database path, and query params.
 */
export function buildDirectUriFromSrv({ srvAnswers = [], txtAnswers = [], originalUri = "" }) {
  const match = String(originalUri || "").match(
    /^mongodb\+srv:\/\/([^@]+)@([^/?]+)(\/[^?]*)?(\?.*)?$/i
  );
  if (!match) return null;

  const [, authPart, , dbPath = "/", rawQuery = ""] = match;
  const hosts = srvAnswers
    .map((ans) => String(ans?.data || "").trim().split(/\s+/))
    .filter((parts) => parts.length >= 4 && parts[2] && parts[3])
    .map((parts) => `${parts[3].replace(/\.$/, "")}:${parts[2]}`);

  if (hosts.length === 0) return null;

  const txtRaw = txtAnswers
    .map((ans) => String(ans?.data || "").replace(/^"|"$/g, "").replace(/"\s*"/g, ""))
    .filter(Boolean)
    .join("&");

  const params = new URLSearchParams(txtRaw);
  if (rawQuery && rawQuery.startsWith("?")) {
    for (const [k, v] of new URLSearchParams(rawQuery.slice(1))) {
      params.set(k, v);
    }
  }
  if (!params.has("tls") && !params.has("ssl")) {
    params.set("tls", "true");
  }

  return `mongodb://${authPart}@${hosts.join(",")}${dbPath || "/"}?${params.toString()}`;
}

async function queryDohRecord(name, type) {
  for (const endpoint of DOH_ENDPOINTS) {
    try {
      const res = await fetch(
        `${endpoint}?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`,
        {
          headers: { Accept: "application/dns-json" },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (!res.ok) continue;
      const json = await res.json();
      if (Array.isArray(json?.Answer) && json.Answer.length > 0) {
        return json.Answer;
      }
    } catch {
      // try next DoH provider
    }
  }
  return [];
}

async function resolveMongoSrvViaDoh(srvUri) {
  const match = String(srvUri || "").match(/^mongodb\+srv:\/\/[^@]+@([^/?]+)/i);
  if (!match) return null;
  const host = match[1];
  const [srvAnswers, txtAnswers] = await Promise.all([
    queryDohRecord(`_mongodb._tcp.${host}`, "SRV"),
    queryDohRecord(host, "TXT"),
  ]);
  return buildDirectUriFromSrv({ srvAnswers, txtAnswers, originalUri: srvUri });
}

async function createConnectedClient(uri) {
  try {
    const client = new MongoClient(uri);
    await client.connect();
    return client;
  } catch (err) {
    if (/^mongodb\+srv:\/\//i.test(uri) && isSrvDnsError(err)) {
      const directUri = await resolveMongoSrvViaDoh(uri);
      if (directUri) {
        const fallbackClient = new MongoClient(directUri);
        await fallbackClient.connect();
        return fallbackClient;
      }
    }
    throw err;
  }
}

export async function connectToDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("Please add your MongoDB URI to .env.local");
  }

  if (!global._mongoClientPromise) {
    global._mongoClientPromise = createConnectedClient(uri).catch((err) => {
      // Never cache a permanently rejected connection promise across requests
      global._mongoClientPromise = null;
      throw err;
    });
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

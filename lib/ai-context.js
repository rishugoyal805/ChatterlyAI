export const DEFAULT_HISTORY_LIMIT = 10;
export const DEFAULT_MAX_TURN_CHARS = 700;
export const DEFAULT_MAX_NOTES = 3;
export const DEFAULT_MAX_NOTE_CHARS = 220;

const IGNORED_PLACEHOLDERS = new Set([
  "start a conversation",
  "[missing user message]",
  "[missing ai response]",
  "this message was deleted",
  "⚠️ server error. please try again later.",
  "⚠️ failed to generate image. try again.",
]);

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Strips a leading `@ai` mention token if present so comparisons against
 * freshly-triggered friend chat prompts stay accurate.
 */
function stripMentionPrefix(text) {
  return normalizeText(text).replace(/^@ai\b[:,\s-]*/i, "").trim();
}

/**
 * Normalizes a list of UI or DB messages into bounded CrewAI `HistoryItem`
 * records (`{ role, sender, content }`), omitting system/deleted placeholders
 * and avoiding duplication of the current prompt when already persisted.
 */
export function buildConversationHistory(messages, options = {}) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return [];
  }

  const limit =
    Number.isInteger(options.limit) && options.limit > 0
      ? options.limit
      : DEFAULT_HISTORY_LIMIT;
  const maxTurnChars =
    Number.isInteger(options.maxTurnChars) && options.maxTurnChars > 0
      ? options.maxTurnChars
      : DEFAULT_MAX_TURN_CHARS;
  const currentPrompt = stripMentionPrefix(options.currentPrompt || "");
  const nameByEmail =
    options.nameByEmail && typeof options.nameByEmail === "object"
      ? options.nameByEmail
      : {};

  const normalized = [];

  for (const msg of messages) {
    if (!msg || typeof msg !== "object") continue;
    if (msg.deleted || msg.role === "system") continue;

    const rawText = normalizeText(msg.text || msg.content);
    const isImage = Boolean(msg.isImg);
    if (!rawText && !isImage) continue;

    if (IGNORED_PLACEHOLDERS.has(rawText.toLowerCase())) continue;

    const isAssistant =
      msg.role === "ai" ||
      msg.role === "bot" ||
      msg.role === "assistant" ||
      msg.isAI === true ||
      msg.senderEmail === "AI" ||
      msg.senderName === "AI";

    const role = isAssistant ? "assistant" : "user";
    const senderKey = normalizeText(msg.senderEmail || msg.senderName).toLowerCase();
    const mappedSender = senderKey ? nameByEmail[senderKey] : "";
    const sender = normalizeText(
      msg.sender ||
        mappedSender ||
        msg.senderName ||
        msg.senderEmail ||
        (isAssistant ? "ChatterlyAI" : "User")
    ).slice(0, 80);

    const contentSource = isImage
      ? rawText
        ? `[Generated image: ${rawText}]`
        : "[Generated image]"
      : rawText;

    const content = contentSource.slice(0, maxTurnChars);
    if (!content) continue;

    normalized.push({ role, sender, content });
  }

  // If the current prompt was already persisted as the final user turn, remove
  // that duplicate tail so `message` carries the live turn once.
  if (currentPrompt && normalized.length > 0) {
    const last = normalized[normalized.length - 1];
    if (
      last.role === "user" &&
      stripMentionPrefix(last.content).toLowerCase() ===
        currentPrompt.toLowerCase()
    ) {
      normalized.pop();
    }
  }

  return normalized.slice(-limit);
}

/**
 * Builds the `user_context` object expected by the Agentic `/chat` endpoint.
 */
export function buildUserContextPayload({
  name = "",
  preferredMode = "",
  chatTitle = "",
  tags = [],
  recentNotes = [],
} = {}) {
  const cleanTags = Array.isArray(tags)
    ? [
        ...new Set(
          tags.map((t) => normalizeText(t).slice(0, 30)).filter(Boolean)
        ),
      ].slice(0, 6)
    : [];

  const cleanNotes = Array.isArray(recentNotes)
    ? [
        ...new Set(
          recentNotes
            .map((n) =>
              normalizeText(typeof n === "string" ? n : n?.text).slice(
                0,
                DEFAULT_MAX_NOTE_CHARS
              )
            )
            .filter(Boolean)
        ),
      ].slice(0, DEFAULT_MAX_NOTES)
    : [];

  return {
    name: normalizeText(name).slice(0, 80) || null,
    preferred_mode: normalizeText(preferredMode).slice(0, 60) || null,
    chat_title: normalizeText(chatTitle).slice(0, 100) || null,
    tags: cleanTags,
    recent_notes: cleanNotes,
  };
}

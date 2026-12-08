/**
 * Lightweight zero-cost lexical/BM25-style retrieval & citation formatting for
 * per-page PDF / lecture note chunks stored in MongoDB.
 */

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "can", "did", "do",
  "does", "for", "from", "had", "has", "have", "how", "i", "if", "in", "into",
  "is", "it", "its", "me", "my", "no", "not", "of", "on", "or", "our", "out",
  "so", "that", "the", "their", "them", "then", "there", "these", "they", "this",
  "to", "up", "was", "we", "were", "what", "when", "where", "which", "who",
  "why", "will", "with", "you", "your",
]);

export function tokenizeForRag(text) {
  if (!text || typeof text !== "string") return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/**
 * Scores and selects top-K relevant PDF page chunks for a query without external
 * vector databases or paid embedding APIs.
 */
export function rankRelevantChunks(chunks, query, topK = 4) {
  if (!Array.isArray(chunks) || chunks.length === 0) return [];
  const qTokens = [...new Set(tokenizeForRag(query))];

  if (qTokens.length === 0) {
    return chunks.slice(0, topK).map((c) => ({ ...c, score: 0 }));
  }

  const scored = chunks.map((chunk) => {
    const text = String(chunk.text || "");
    const lowerText = text.toLowerCase();
    const docTokens = Array.isArray(chunk.tokens)
      ? chunk.tokens
      : tokenizeForRag(text);

    const freq = new Map();
    for (const tok of docTokens) {
      freq.set(tok, (freq.get(tok) || 0) + 1);
    }

    let score = 0;
    for (const qt of qTokens) {
      const tf = freq.get(qt) || 0;
      if (tf > 0) {
        score += 1 + Math.log1p(tf);
      } else if (lowerText.includes(qt)) {
        score += 0.6;
      }
    }

    // Slight boost for early/intro pages when scores tie
    const lengthNorm = Math.max(1, Math.sqrt(Math.max(20, docTokens.length) / 80));
    return {
      ...chunk,
      score: Number((score / lengthNorm).toFixed(4)),
    };
  });

  scored.sort((a, b) => b.score - a.score || (a.pageNumber || 0) - (b.pageNumber || 0));

  const positive = scored.filter((c) => c.score > 0);
  if (positive.length > 0) {
    return positive.slice(0, topK);
  }
  // If no lexical overlap (e.g. "summarize the document"), return opening pages
  return chunks.slice(0, Math.min(topK, 3)).map((c) => ({ ...c, score: 0.1 }));
}

export function formatDocumentContextForPrompt(topChunks) {
  if (!Array.isArray(topChunks) || topChunks.length === 0) return "";
  const excerpts = topChunks.map((c) => {
    const snippet = String(c.text || "").trim().slice(0, 900);
    return `[Source: ${c.fileName} · p.${c.pageNumber}]\n${snippet}`;
  });
  return (
    "ATTACHED STUDY DOCUMENT EXCERPTS (cite page sources inline like [FileName.pdf · p.4] whenever you use facts from them):\n\n" +
    excerpts.join("\n\n---\n\n")
  );
}

/**
 * Pure utilities for sequential "Previous / Next Prompt" navigation across
 * loaded and paginated conversation messages.
 */

export function getUserPromptIndices(messages = [], isUserMessage = null) {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  const check =
    typeof isUserMessage === "function"
      ? isUserMessage
      : (m) => m?.role === "user";

  const indices = [];
  for (let i = 0; i < messages.length; i += 1) {
    if (check(messages[i], i)) {
      indices.push(i);
    }
  }
  return indices;
}

/**
 * Resolves the next prompt cursor and message index to focus for `direction`
 * (-1 for Previous / Up, +1 for Next / Down).
 */
export function resolvePromptStep({
  promptIndices = [],
  currentCursor = null,
  direction = -1,
  anchorMsgIdx = null,
  canLoadOlder = false,
} = {}) {
  const total = promptIndices.length;
  if (total === 0) {
    return {
      cursor: null,
      msgIndex: null,
      shouldLoadOlder: Boolean(direction < 0 && canLoadOlder),
    };
  }

  if (
    typeof currentCursor === "number" &&
    currentCursor >= 0 &&
    currentCursor < total
  ) {
    if (direction < 0) {
      if (currentCursor > 0) {
        const next = currentCursor - 1;
        return { cursor: next, msgIndex: promptIndices[next], shouldLoadOlder: false };
      }
      return {
        cursor: 0,
        msgIndex: promptIndices[0],
        shouldLoadOlder: Boolean(canLoadOlder),
      };
    }
    const next = Math.min(total - 1, currentCursor + 1);
    return { cursor: next, msgIndex: promptIndices[next], shouldLoadOlder: false };
  }

  // No active cursor yet — infer position cleanly from visible anchor message
  if (typeof anchorMsgIdx === "number" && anchorMsgIdx >= 0) {
    if (direction < 0) {
      for (let c = total - 1; c >= 0; c -= 1) {
        if (promptIndices[c] < anchorMsgIdx) {
          return { cursor: c, msgIndex: promptIndices[c], shouldLoadOlder: false };
        }
      }
      return {
        cursor: 0,
        msgIndex: promptIndices[0],
        shouldLoadOlder: Boolean(canLoadOlder),
      };
    }

    for (let c = 0; c < total; c += 1) {
      if (promptIndices[c] > anchorMsgIdx) {
        return { cursor: c, msgIndex: promptIndices[c], shouldLoadOlder: false };
      }
    }
    return { cursor: total - 1, msgIndex: promptIndices[total - 1], shouldLoadOlder: false };
  }

  const fallbackCursor = direction < 0 ? total - 1 : 0;
  return {
    cursor: fallbackCursor,
    msgIndex: promptIndices[fallbackCursor],
    shouldLoadOlder: false,
  };
}

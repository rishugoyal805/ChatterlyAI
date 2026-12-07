/**
 * Copies text to clipboard safely, falling back to execCommand when
 * navigator.clipboard is unavailable or the document lacks focus.
 */
export async function copyToClipboard(text) {
  if (typeof window === "undefined" || text == null) return false;
  const value = String(text);

  try {
    if (navigator?.clipboard?.writeText && document.hasFocus()) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function normalizeEmail(email) {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

export function isValidEmail(email) {
  if (typeof email !== "string") return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePasswordStrength(password) {
  if (typeof password !== "string") return false;
  return (
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Finds a user by email, matching exact/lowercase first and falling back
 * to case-insensitive match for legacy mixed-case accounts.
 */
export async function findUserByEmail(db, rawEmail) {
  if (typeof rawEmail !== "string" || !rawEmail.trim()) return null;
  const trimmed = rawEmail.trim();
  const lower = trimmed.toLowerCase();
  const candidates = trimmed === lower ? [lower] : [trimmed, lower];

  const exact = await db
    .collection("users")
    .findOne({ email: { $in: candidates } });
  if (exact) return exact;

  return db.collection("users").findOne({
    email: { $regex: `^${escapeRegex(lower)}$`, $options: "i" },
  });
}

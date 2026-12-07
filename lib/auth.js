import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { cookies, headers } from "next/headers";
import { jwtVerify } from "jose";
import { ObjectId } from "mongodb";

/**
 * Resolves the authenticated user from NextAuth session or fallback custom JWT.
 * Returns { id, email, name } or null if unauthenticated.
 */
export async function getAuthenticatedUser(req) {
  const session = await getServerSession(authOptions);
  if (session?.user?.email) {
    return {
      id: session.user.id || null,
      email: session.user.email,
      name: session.user.name || "",
    };
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) return null;

  let token = null;
  try {
    const cookieStore = await cookies();
    token = cookieStore.get("auth_token")?.value || null;
  } catch {
    // cookies() unavailable outside request context
  }

  if (!token) {
    try {
      const authHeader =
        req?.headers?.get?.("authorization") ||
        (await headers()).get("authorization");
      if (authHeader?.startsWith("Bearer ")) {
        token = authHeader.slice(7).trim();
      }
    } catch {
      // headers() unavailable outside request context
    }
  }

  if (!token) return null;

  try {
    const secret = new TextEncoder().encode(jwtSecret);
    const { payload } = await jwtVerify(token, secret);
    if (!payload?.email) return null;
    return {
      id: payload.id ? String(payload.id) : null,
      email: String(payload.email),
      name: payload.name ? String(payload.name) : "",
    };
  } catch {
    return null;
  }
}

/**
 * Fetches the MongoDB user document for the currently authenticated caller.
 */
export async function getAuthenticatedDbUser(db, req) {
  const authUser = await getAuthenticatedUser(req);
  if (!authUser?.email) return null;
  return db.collection("users").findOne({ email: authUser.email });
}

/**
 * Returns true if the value is a valid 24-char MongoDB ObjectId string.
 */
export function isValidObjectId(id) {
  return typeof id === "string" && ObjectId.isValid(id);
}

/**
 * Checks whether a chat document's owners array includes the given userId.
 */
export function isChatOwner(chat, userId) {
  if (!chat || !userId || !Array.isArray(chat.owners)) return false;
  const target = userId.toString();
  return chat.owners.some((owner) => owner?.toString() === target);
}

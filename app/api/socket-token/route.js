import { NextResponse } from "next/server";
import { SignJWT } from "jose";
import { getAuthenticatedUser } from "@/lib/auth";

export async function GET(req) {
  try {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const secretRaw =
      process.env.SOCKET_AUTH_SECRET ||
      process.env.JWT_SECRET ||
      process.env.NEXTAUTH_SECRET;

    if (!secretRaw) {
      return NextResponse.json({ token: null });
    }

    const secret = new TextEncoder().encode(secretRaw);
    const token = await new SignJWT({
      email: authUser.email,
      id: authUser.id || null,
      name: authUser.name || "",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(secret);

    return NextResponse.json({ token });
  } catch (error) {
    console.error("Socket token error:", error);
    return NextResponse.json({ token: null }, { status: 500 });
  }
}

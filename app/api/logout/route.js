import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { clearSessionCookies } from "@/lib/session-cookies";

export async function POST(req) {
  const response = NextResponse.json(
    { success: true, message: "Logged out successfully" },
    { status: 200 }
  );

  const cookieStore = await cookies();
  clearSessionCookies(response, cookieStore, req);

  return response;
}

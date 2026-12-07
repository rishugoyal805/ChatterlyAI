import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { getToken } from "next-auth/jwt";

export async function proxy(request) {
  const jwtToken = request.cookies.get("auth_token")?.value;

  if (jwtToken && process.env.JWT_SECRET) {
    try {
      const secret = new TextEncoder().encode(process.env.JWT_SECRET);
      await jwtVerify(jwtToken, secret);
      return NextResponse.next();
    } catch (error) {
      console.error("JWT invalid or expired:", error.message);
      const response = NextResponse.redirect(new URL("/", request.url));
      response.cookies.delete("auth_token");
      return response;
    }
  }

  if (process.env.NEXTAUTH_SECRET) {
    try {
      const nextAuthToken = await getToken({
        req: request,
        secret: process.env.NEXTAUTH_SECRET,
      });
      if (nextAuthToken) {
        return NextResponse.next();
      }
    } catch (error) {
      console.error("NextAuth token verification failed:", error.message);
    }
  }

  return NextResponse.redirect(new URL("/", request.url));
}

export const config = {
  matcher: ["/dashboard/:path*", "/chat/:path*", "/ask-doubt/:path*", "/profile/:path*"],
};

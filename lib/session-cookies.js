const KNOWN_AUTH_COOKIE_NAMES = [
  "auth_token",
  "next-auth.session-token",
  "next-auth.session-token.0",
  "next-auth.session-token.1",
  "__Secure-next-auth.session-token",
  "__Secure-next-auth.session-token.0",
  "__Secure-next-auth.session-token.1",
  "next-auth.csrf-token",
  "__Host-next-auth.csrf-token",
  "next-auth.callback-url",
  "__Secure-next-auth.callback-url",
  "next-auth.pkce.code_verifier",
  "__Secure-next-auth.pkce.code_verifier",
  "next-auth.state",
  "__Secure-next-auth.state",
];

/**
 * Builds cookie clearing specifications covering localhost, HTTPS __Secure-/__Host-,
 * and SameSite=None auth_token attributes so browsers always accept deletion.
 */
export function buildCookieClearSpecs(
  existingCookieNames = [],
  { isHttps = false, isProd = false } = {}
) {
  const allNames = Array.from(
    new Set([...KNOWN_AUTH_COOKIE_NAMES, ...existingCookieNames.filter(Boolean)])
  );

  const specs = [];
  for (const name of allNames) {
    const requiresSecure =
      name.startsWith("__Secure-") ||
      name.startsWith("__Host-") ||
      isHttps ||
      isProd;

    if (name === "auth_token") {
      specs.push({
        name,
        options: {
          httpOnly: true,
          secure: isProd || isHttps,
          sameSite: isProd ? "none" : "lax",
          expires: new Date(0),
          maxAge: 0,
          path: "/",
          ...(isProd ? {} : { domain: "localhost" }),
        },
      });
      // Fallback deletion without domain/SameSite=None in case cookie was set locally
      specs.push({
        name,
        options: {
          httpOnly: true,
          secure: requiresSecure,
          sameSite: "lax",
          expires: new Date(0),
          maxAge: 0,
          path: "/",
        },
      });
      continue;
    }

    specs.push({
      name,
      options: {
        httpOnly: !name.includes("csrf"),
        secure: requiresSecure,
        sameSite: "lax",
        expires: new Date(0),
        maxAge: 0,
        path: "/",
      },
    });
  }

  return specs;
}

/**
 * Clears all custom JWT and NextAuth cookies on a NextResponse.
 */
export function clearSessionCookies(response, cookieStore, req = null) {
  const existingNames =
    typeof cookieStore?.getAll === "function"
      ? cookieStore.getAll().map((c) => c.name)
      : [];

  const proto = req?.headers?.get?.("x-forwarded-proto") || "";
  const isHttps =
    proto === "https" ||
    Boolean(req?.url && String(req.url).startsWith("https://"));
  const isProd = process.env.NODE_ENV === "production";

  const specs = buildCookieClearSpecs(existingNames, { isHttps, isProd });
  for (const spec of specs) {
    response.cookies.set(spec.name, "", spec.options);
  }
  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}

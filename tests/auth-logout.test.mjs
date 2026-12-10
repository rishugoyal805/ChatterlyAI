import test from "node:test";
import assert from "node:assert/strict";
import { buildCookieClearSpecs } from "../lib/session-cookies.js";

test("buildCookieClearSpecs always marks __Secure- and __Host- cookies secure without domain", () => {
  const specs = buildCookieClearSpecs(["custom_cookie"], {
    isHttps: false,
    isProd: false,
  });

  const secSession = specs.find(
    (s) => s.name === "__Secure-next-auth.session-token"
  );
  assert.ok(secSession);
  assert.equal(secSession.options.secure, true);
  assert.equal(secSession.options.maxAge, 0);
  assert.equal(secSession.options.domain, undefined);

  const hostCsrf = specs.find((s) => s.name === "__Host-next-auth.csrf-token");
  assert.ok(hostCsrf);
  assert.equal(hostCsrf.options.secure, true);
  assert.equal(hostCsrf.options.domain, undefined);
  assert.equal(hostCsrf.options.path, "/");

  const custom = specs.find((s) => s.name === "custom_cookie");
  assert.ok(custom);
  assert.equal(custom.options.maxAge, 0);
});

test("buildCookieClearSpecs clears auth_token with production SameSite=None and fallback", () => {
  const specs = buildCookieClearSpecs([], { isHttps: true, isProd: true });
  const authSpecs = specs.filter((s) => s.name === "auth_token");
  assert.equal(authSpecs.length, 2);
  assert.equal(authSpecs[0].options.sameSite, "none");
  assert.equal(authSpecs[0].options.secure, true);
  assert.equal(authSpecs[1].options.sameSite, "lax");
});

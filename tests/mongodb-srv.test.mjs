import test from "node:test";
import assert from "node:assert/strict";
import { buildDirectUriFromSrv } from "../lib/mongodb.js";

test("buildDirectUriFromSrv converts mongodb+srv URI to multi-shard mongodb URI", () => {
  const srvAnswers = [
    { data: "0 0 27017 shard-00-01.example.mongodb.net." },
    { data: "0 0 27017 shard-00-00.example.mongodb.net." },
  ];
  const txtAnswers = [{ data: '"authSource=admin&replicaSet=atlas-xyz-shard-0"' }];

  const out = buildDirectUriFromSrv({
    srvAnswers,
    txtAnswers,
    originalUri:
      "mongodb+srv://user:p%40ss@cluster0.example.mongodb.net/chatterly?retryWrites=true&w=majority",
  });

  assert.ok(out);
  assert.match(
    out,
    /^mongodb:\/\/user:p%40ss@shard-00-01\.example\.mongodb\.net:27017,shard-00-00\.example\.mongodb\.net:27017\/chatterly\?/
  );
  const parsed = new URLSearchParams(out.split("?")[1]);
  assert.equal(parsed.get("authSource"), "admin");
  assert.equal(parsed.get("replicaSet"), "atlas-xyz-shard-0");
  assert.equal(parsed.get("retryWrites"), "true");
  assert.equal(parsed.get("w"), "majority");
  assert.equal(parsed.get("tls"), "true");
});

test("buildDirectUriFromSrv returns null for non-srv URIs or empty SRV answers", () => {
  assert.equal(
    buildDirectUriFromSrv({
      srvAnswers: [{ data: "0 0 27017 localhost." }],
      originalUri: "mongodb://localhost:27017/app",
    }),
    null
  );
  assert.equal(
    buildDirectUriFromSrv({
      srvAnswers: [],
      originalUri: "mongodb+srv://user:pass@cluster0.example.mongodb.net/app",
    }),
    null
  );
});

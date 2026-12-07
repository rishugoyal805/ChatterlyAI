import fs from "node:fs";
import path from "node:path";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.resolve(process.cwd(), ".env.local"));
loadEnvFile(path.resolve(process.cwd(), ".env"));

const { connectToDatabase, ensureIndexes } = await import("../lib/mongodb.js");

async function main() {
  const { client, db } = await connectToDatabase();
  try {
    const results = await ensureIndexes(db);
    for (const r of results) {
      console.log(`[${r.status}] ${r.collection}.${r.name}${r.message ? ` — ${r.message}` : ""}`);
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("Failed to ensure indexes:", err);
  process.exit(1);
});

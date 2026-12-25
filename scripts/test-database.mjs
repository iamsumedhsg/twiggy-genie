import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import postgres from "postgres";

const password = randomUUID();
const port = 55432;
const cluster = new EmbeddedPostgres({
  databaseDir: await mkdtemp(join(tmpdir(), "twiggy-foundation-")),
  password, port, persistent: false, postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});
const url = `postgres://postgres:${password}@127.0.0.1:${port}/postgres`;
function run(command) {
  execFileSync(process.execPath, ["scripts/catalogue.mjs", command, "--test-db"], {
    env: { ...process.env, TEST_DATABASE_URL: url }, stdio: "inherit",
  });
}

await cluster.initialise();
await cluster.start();
const sql = postgres(url, { max: 1 });
try {
  run("migrate");
  run("seed");
  run("verify");
  await sql`CREATE TABLE state_probe (dish_id text REFERENCES dishes(id), marker text)`;
  await sql`INSERT INTO state_probe VALUES ('D0001', 'retained')`;
  run("seed");
  run("verify");
  const [probe] = await sql`SELECT * FROM state_probe`;
  assert.deepEqual(probe, { dish_id: "D0001", marker: "retained" });
  console.log("Both seeds match all source rows. Referencing state survived.");
  if (process.argv.includes("--accounts")) {
    execFileSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test"], {
      env: { ...process.env, TWIGGY_LIVE_SMOKE: "0", DATABASE_URL: url, TOKEN_KEY: randomBytes(32).toString("hex") },
      stdio: "inherit",
    });
  }
} finally {
  await sql.end();
  await cluster.stop();
}

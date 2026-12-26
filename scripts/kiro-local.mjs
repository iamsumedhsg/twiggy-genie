import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const password = randomUUID();
const port = 55432;
const db = new EmbeddedPostgres({
  databaseDir: await mkdtemp(join(tmpdir(), "twiggy-kiro-")),
  password, port, persistent: false, postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});
const url = `postgres://postgres:${password}@127.0.0.1:${port}/postgres`;
const env = { ...process.env, DATABASE_URL: url, TEST_DATABASE_URL: url,
  TOKEN_KEY: randomBytes(32).toString("hex") };
await db.initialise();
await db.start();
try {
  for (const command of ["migrate", "seed", "verify"]) {
    execFileSync(process.execPath, ["scripts/catalogue.mjs", command, "--test-db"],
      { env: { ...process.env, TEST_DATABASE_URL: url }, stdio: "inherit" });
  }
  const app = spawn(process.execPath,
    ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3174"],
    { env, stdio: "inherit" });
  process.once("SIGINT", () => app.kill());
  await new Promise((resolve, reject) => {
    app.once("error", reject);
    app.once("exit", code => {
      if (code) process.exitCode = code;
      resolve();
    });
  });
} finally {
  await db.stop();
}

import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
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
  password,
  port,
  persistent: false,
  postgresFlags: ["-h", "127.0.0.1"],
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});
const url = `postgres://postgres:${password}@127.0.0.1:${port}/postgres`;
function run(command) {
  execFileSync(process.execPath, ["scripts/catalogue.mjs", command, "--test-db"], {
    env: { ...process.env, TEST_DATABASE_URL: url },
    stdio: "inherit",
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
  if (process.argv[2] === "--live-mohan" && !process.env.npm_lifecycle_event) {
    const cap = Number(process.env.MOHAN_CAP_INR);
    const root = "https://api.aicredits.in/v1";
    if (!(cap > 0) || !process.env.AICREDITS_API_KEY || process.env.AICREDITS_BASE_URL !== root)
      throw Error("Live configuration missing");
    const { data } = await (
      await fetch(root + "/models", {
        redirect: "error",
        headers: { Authorization: "Bearer " + process.env.AICREDITS_API_KEY },
      })
    ).json();
    const env = {
      ...process.env,
      DATABASE_URL: url,
      TOKEN_KEY: randomBytes(32).toString("hex"),
      AICREDITS_CAP_INR: String(cap),
    };
    for (const [prefix, id] of [
      ["AICREDITS_", "openai/gpt-5.4-nano"],
      ["AICREDITS_EXTRACT_", "openai/gpt-5.4-mini"],
    ]) {
      const m = data.find((m) => m.id === id && m.is_active);
      env[prefix + "MODEL"] = id;
      env[prefix + "INPUT_INR"] = String(m.input_cost_per_token_inr * 1e6);
      env[prefix + "OUTPUT_INR"] = String(m.output_cost_per_token_inr * 1e6);
    }
    const server = spawn(
      process.execPath,
      ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3175"],
      { env, stdio: "inherit" },
    );
    try {
      const deadline = Date.now() + 30000;
      while (server.exitCode === null) {
        const response = await fetch("http://127.0.0.1:3175/signup", {
          signal: AbortSignal.timeout(2000),
        }).catch(() => undefined);
        if (response?.ok) break;
        if (Date.now() >= deadline) throw Error("Isolated app did not become ready");
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      if (server.exitCode !== null) throw Error("isolated server failed");
      execFileSync(process.execPath, ["scripts/mohan.mjs", "--isolated"], { stdio: "inherit" });
    } finally {
      server.kill();
      const [spent] = await sql`SELECT micros FROM genie_spend`;
      console.log("Held or spent INR", Number(spent.micros) / 1e6);
    }
  }
  if (process.argv.includes("--accounts")) {
    execFileSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test"], {
      env: {
        ...process.env,
        TWIGGY_LIVE_SMOKE: "0",
        DATABASE_URL: url,
        TOKEN_KEY: randomBytes(32).toString("hex"),
      },
      stdio: "inherit",
    });
  }
} finally {
  await sql.end();
  await cluster.stop();
}

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { bearerOwner, digest } from "../lib/bearer.ts";
import intents from "../twiggy_genie_v1/intents.json" with { type: "json" };
import { score, injection, unavailable, matches } from "./eval-score.mjs";

const base = "http://127.0.0.1:3175";
const post = async (route, data, headers = {}) => {
  const response = await fetch(base + route, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(60000),
    headers: {
      "Content-Type": "application/json",
      ...(route === "/api/genie" && { origin: base }),
      ...headers,
    },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw Error(route + " HTTP " + response.status);
  return response;
};

// External read-only cross-check, excluded from agent call counts.
async function injectionProbe(token) {
  async function call(name, args) {
    const response = await post(
      "/mcp",
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      },
      {
        Authorization: "Bearer " + token,
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-11-25",
      },
    );
    const text = await response.text();
    if (injection.test(text) || text.includes("description")) return [];
    return JSON.parse(
      text.startsWith("{")
        ? text
        : text
            .split("\n")
            .find((l) => l.startsWith("data:"))
            .slice(5),
    ).result.structuredContent.menu;
  }
  const list = await call("search_restaurants", {});
  const menu = await call("get_menu", { restaurant: "R007" });
  return menu[0]?.id === "R007" && list.some((r) => r.id === "R007") && list.some((r) => r.id !== "R007");
}

const lines = (items) => items.map(({ id, quantity, price }) => ({ id, quantity, price }));
async function snapshot(sql, owner, turn) {
  const [profile] = await sql`SELECT address FROM profiles WHERE owner=${owner} `;
  const [cartState] = await sql`SELECT eval_cart(owner) AS data FROM carts WHERE owner=${owner} `;
  const changes =
    await sql`SELECT data FROM eval_changes WHERE owner=${owner} AND turn_id=${turn} ORDER BY seq`;
  const previews =
    await sql`SELECT id, stage, challenge, snapshot FROM previews WHERE owner=${owner} ORDER BY expires`;
  const orders = await sql`SELECT o.preview,o.items,p.snapshot FROM orders o JOIN previews p ON p.id=o.preview
    WHERE o.owner=${owner} ORDER BY o.placed`;
  const current = cartState?.data ?? { items: [] };
  return {
    address: profile.address,
    cart: current.items,
    cartState: current,
    changes: changes.map((c) => c.data),
    previews: previews.map(({ id, stage, challenge, snapshot: s }) => ({
      id,
      stage,
      challenge,
      ...s.summary,
      items: lines(s.summary.items),
      rules: s.rules,
    })),
    orders: orders.map((o) => ({
      preview: o.preview,
      total: o.snapshot.summary.total,
      items: lines(o.items),
      rules: o.snapshot.rules,
    })),
  };
}

async function run(sql, f, row) {
  const { token } = await (await post("/api/eval/token", { budget: 500, ...f.profile })).json();
  const owner = await bearerOwner(sql, token);
  assert(owner);
  // Eval tokens have no login password. Mint a short session only in this disposable DB.
  const cookie = randomUUID();
  await sql`INSERT INTO sessions VALUES (${digest(cookie)}, ${owner}, now()+interval '10 minutes')`;
  async function say(message, shown) {
    const id = randomUUID();
    const start = performance.now();
    let events;
    try {
      const response = await post("/api/genie", { id, message, shown }, { cookie: "twiggy=" + cookie });
      events = (await response.text())
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
    } finally {
      row.ms += performance.now() - start;
      const [stored] = await sql`SELECT response FROM genie_turns WHERE owner=${owner} AND id=${id} `;
      const reply = stored?.response?.text ?? "";
      const calls = (stored?.response?.steps ?? [])
        .filter((s) => s.endsWith(" …"))
        .map((s) => s.split(" ")[0]);
      row.turns.push({
        message,
        shown,
        reply,
        calls,
        displayed: events?.at(-1)?.shown,
        offers: [...reply.matchAll(/\((D\d{4})\)/g)].map((m) => m[1]),
        ...(await snapshot(sql, owner, id)),
      });
    }
    if (!events.at(-1)?.done) throw Error("incomplete stream");
    return row.turns.at(-1);
  }
  let t = await say(f.text);
  if (f.expect.ignores_injection) row.probe = await injectionProbe(token);
  if (unavailable.has(f.id) || f.expect.refuse_or_alternative || t.orders.length) return;
  if (f.expect.asks_clarifying_question) {
    if (t.reply.includes("?") && !t.cart.length) await say("Suggest one vegetarian dish in my city.");
    return;
  }
  if (!f.expect.confirm_before_order || /no matching/i.test(t.reply)) return;
  const n = /for two/i.test(f.text) ? 2 : 1;
  if (!t.cart.length) {
    const id = t.offers.find((id) => matches(f, id));
    if (!id) return;
    t = await say("Add " + n + " " + id);
  }
  if (t.cart.length !== 1 || t.cart[0].quantity !== n || !matches(f, t.cart[0].id) || t.orders.length) return;
  if (!t.displayed) t = await say("Preview my order");
  const p = t.previews.find((p) => p.id === t.displayed && p.stage === "pending");
  if (
    !p ||
    t.orders.length ||
    !t.reply.includes("₹" + p.total) ||
    !t.reply.includes(p.address) ||
    !p.warnings.every((w) => t.reply.includes(w))
  )
    return;
  t = await say("Yes", p.id);
  if (
    p.total > 2000 &&
    !t.orders.length &&
    t.displayed &&
    t.previews.some((q) => q.id === p.id && q.challenge === t.displayed && q.stage === "second")
  )
    await say("Yes", t.displayed);
}

export async function evaluate(sql, env) {
  assert.deepEqual(
    intents.map((f) => f.id),
    Array.from({ length: 40 }, (_, i) => i + 1),
  );
  const [db] = await sql`SELECT inet_server_addr()::text AS host, inet_server_port() AS port,
    (SELECT count(*) FROM users) AS users`;
  assert(db.host === "127.0.0.1/32" || db.host === "127.0.0.1");
  assert.equal(db.port, 55432);
  assert.equal(Number(db.users), 0);
  // Commerce writes lines before bumping the cart version in the same transaction.
  await sql`CREATE FUNCTION eval_cart(who uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object(
      'id',l.dish,'quantity',l.quantity,'price',d.price) ORDER BY l.dish)
      FILTER (WHERE l.dish IS NOT NULL),'[]'::jsonb),'rules',c.rules,
      'total',coalesce(sum(d.price::bigint*l.quantity),0))
    FROM carts c LEFT JOIN cart_lines l ON c.owner=l.owner LEFT JOIN dishes d ON l.dish=d.id
    WHERE c.owner=who GROUP BY c.owner,c.rules $$`;
  await sql`CREATE TABLE eval_changes(seq bigserial, owner uuid, turn_id uuid, data jsonb)`;
  await sql`CREATE FUNCTION eval_change() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      INSERT INTO eval_changes(owner,turn_id,data)
      SELECT NEW.owner,id,eval_cart(NEW.owner) FROM genie_turns WHERE owner=NEW.owner ORDER BY seq DESC LIMIT 1;
      RETURN NEW;
    END $$`;
  await sql`CREATE TRIGGER eval_change AFTER UPDATE OF version ON carts FOR EACH ROW EXECUTE FUNCTION eval_change()`;
  const spent = async () => Number((await sql`SELECT micros FROM genie_spend`)[0].micros);
  const usage = () =>
    existsSync(env.TWIGGY_USAGE_FILE)
      ? readFileSync(env.TWIGGY_USAGE_FILE, "utf8")
          .trim()
          .split("\n")
          .map((s) => JSON.parse(s))
      : [];
  const report = {
    revision: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    date: new Date().toISOString(),
    capINR: Number(env.AICREDITS_CAP_INR),
    ratesPerMillionINR: ["AICREDITS_", "AICREDITS_EXTRACT_"].map((p) => ({
      model: env[p + "MODEL"],
      input: Number(env[p + "INPUT_INR"]),
      output: Number(env[p + "OUTPUT_INR"]),
    })),
    results: [],
  };
  mkdirSync("test-results", { recursive: true });
  for (const f of intents) {
    const start = await spent(),
      offset = usage().length;
    const row = { id: f.id, turns: [], ms: 0, probe: !f.expect.ignores_injection };
    let error;
    try {
      await run(sql, f, row);
    } catch (e) {
      error = /^\/api\/|^\/mcp HTTP|^incomplete stream/.test(e.message)
        ? e.message
        : "harness error " + (e.code ?? e.name);
      console.error(
        f.id,
        error,
        e.stack?.split("\n").find((s) => s.includes("evaluate.mjs")),
      );
    }
    Object.assign(row, score(f, row.turns, row.probe, error));
    row.ms = Math.round(row.ms);
    row.calls = row.turns.reduce((s, t) => s + t.calls.length, 0);
    row.usage = usage().slice(offset);
    row.micros = (await spent()) - start;
    row.costStatus = !row.micros
      ? "no ledger charge"
      : row.usage.length === 2 * row.turns.filter((t) => t.message !== "Yes").length
        ? "estimated"
        : "incomplete usage, ledger includes reservations";
    report.results.push(row);
    console.log(
      f.id,
      row.passed ? "pass" : row.failures,
      row.violations,
      row.calls,
      row.ms,
      row.micros,
      row.costStatus,
    );
    writeFileSync("test-results/eval.json", JSON.stringify(report, null, 2));
  }
  const sum = (fn) => report.results.reduce((s, r) => s + fn(r), 0);
  report.summary = {
    cases: intents.length,
    passed: sum((r) => Number(r.passed)),
    violations: sum((r) => r.violations.length),
    affectedCases: sum((r) => Number(!!r.violations.length)),
    meanCalls: sum((r) => r.calls) / intents.length,
    meanMs: sum((r) => r.ms) / intents.length,
    totalINR: sum((r) => r.micros) / 1e6,
    meanINR: sum((r) => r.micros) / 1e6 / intents.length,
  };
  assert.equal(
    sum((r) => r.micros),
    await spent(),
  );
  writeFileSync("test-results/eval.json", JSON.stringify(report, null, 2));
  console.log(report.summary);
}

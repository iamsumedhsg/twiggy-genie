import { test, expect } from "@playwright/test";
import { compact, restrictionsV1, actionV1, parameters, operations } from "../lib/agents/contracts";
import { readState } from "../lib/agents/state";
import { decode } from "../lib/agents/protocol";
export const empty = {
  spend: { value: null, evidence: null, comparison: null },
  minutes: { value: null, evidence: null },
  diet: null,
  dietEvidence: null,
  allergens: [],
  unresolved: [],
  overrideEvidence: null,
};
test("legacy turns and invalid saved state cannot revive a preview", () => {
  const pending = { confirmation: crypto.randomUUID(), version: 2 };
  expect(readState({ pending }).pending).toBeUndefined();
  expect(readState({ ...readState(null), pending, extra: true }).pending).toBeUndefined();
  expect(readState({ ...readState(null), pending }).pending).toEqual(pending);
});
test("null cannot clear a cart rule", () => {
  expect(compact({ spend: null, minutes: 30 })).toEqual({ minutes: 30 });
  expect(restrictionsV1.parse(empty)).toEqual(empty);
  for (const bad of [
    { spend: undefined },
    { minutes: { value: 30, evidence: null } },
    { diet: "vegan" },
    { approval: true },
    { spend: { ...empty.spend, comparison: "lt" } },
  ])
    expect(restrictionsV1.safeParse({ ...empty, ...bad }).success).toBe(false);
  expect(actionV1.safeParse({ action: "place_order" }).success).toBe(false);
});
for (const role of Object.keys(operations) as (keyof typeof operations)[]) {
  test(role, () => expect(JSON.stringify(parameters(role), null, 2)).toMatchSnapshot(role + ".json"));
}
test("reject multiple calls and truncation", async () => {
  const call = {
    index: 0,
    id: "id",
    function: { name: "extract_restrictions_v1", arguments: JSON.stringify(empty) },
  };
  for (const [calls, finish] of [
    [[call, call], "tool_calls"],
    [[call], "length"],
    [[call], null],
  ]) {
    const chunk = { choices: [{ index: 0, delta: { tool_calls: calls }, finish_reason: finish }] };
    await expect(
      decode(
        "extract_restrictions_v1",
        new Response("data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n"),
      ),
    ).rejects.toThrow();
  }
});

import { reconcile } from "../lib/agents/reconcile";
import postgres from "postgres";
import { reservePair } from "../lib/agents/budget";
const rules = { spend: 299, minutes: 30, allergens: ["peanut"], diets: ["veg"] };
test("price wording and scope", () => {
  for (const phrase of ["under ₹300", "up to ₹300", "300 tak"]) {
    const limit = reconcile(phrase, rules, empty).changes.spend!;
    expect([299, 300, 301].map((n) => n <= limit)).toEqual([true, !phrase.startsWith("under"), false]);
  }
  for (const phrase of [
    "Under ₹150 each",
    "make it two",
    "D2114",
    "what if I spent ₹800?",
    "raise the budget a bit",
    "under 500 or 700",
    "under 1",
    "under 25 minutes",
  ])
    expect(reconcile(phrase, rules, empty).changes.spend).toBeUndefined();
  expect(reconcile("up to 600", rules, undefined, true).changes).toEqual({});
  expect(reconcile("under 250", rules, undefined, true).changes.spend).toBe(249);
  const bare = { ...empty, spend: { value: 2200, evidence: "2200", comparison: "lte" as const } };
  expect(reconcile("Raise my spending limit to 2200", rules, bare).changes.spend).toBe(2200);
  expect(reconcile("Add D2200", rules, bare).changes.spend).toBeUndefined();
  expect(
    reconcile("Raise my spending limit to 2200", rules, {
      ...bare,
      spend: { ...bare.spend, comparison: "lt" },
    }).changes.spend,
  ).toBeUndefined();
  const forged = reconcile("600 tak", rules, {
    ...empty,
    spend: { value: 600, evidence: "up to 600", comparison: "lte" },
  });
  expect(forged.problem).toBeTruthy();
  expect(forged.changes.spend).toBeUndefined();
});
test("dietary evidence and aliases survive outages", () => {
  const quoted = { ...empty, allergens: [{ name: "gluten", evidence: "gluten" }] };
  expect(reconcile("gluten free", rules, quoted).question).toBeUndefined();
  expect(reconcile("I like gluten", rules, quoted).question).toBe("diet");
  expect(reconcile("Ab se soy aur doodh nahi, please", rules).changes.allergens).toEqual(["soy", "dairy"]);
  expect(reconcile("no nuts", rules).changes.allergens).toEqual(["peanut", "tree_nut"]);
  expect(reconcile("I am allergic to sesame", rules, empty).question).toBe("diet");
  expect(reconcile("Jain food, gluten free", rules, empty).changes).toMatchObject({
    diet: "jain",
    allergens: ["gluten"],
  });
});
test("concurrent reservations cannot split a pair", async () => {
  const url = new URL(process.env.DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.port !== "55432") throw Error("Disposable PostgreSQL required");
  const sql = postgres(url.href);
  try {
    const [row] = await sql`select micros from genie_spend`;
    const cap = Number(row.micros) + 10;
    const held = await Promise.all([reservePair(sql, cap, 6, 4), reservePair(sql, cap, 6, 4)]);
    expect(held.sort()).toEqual([false, true]);
  } finally {
    await sql.end();
  }
});

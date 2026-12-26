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

import { advise, balance, cartAdvice } from "../lib/agents/advice";
import type { Dish, Filters } from "../lib/menu";
import data from "../twiggy_genie_v1/dishes.json" with { type: "json" };

test("temporary advice filters, cart totals, multi-line deadlines and stale reads", async () => {
  const dish = (id: string, eta: number) => ({
    ...data.find((d) => d.id === id)!,
    eta,
    quantity: 1,
    restaurant: "Chaat Hub 1",
    is_open: true,
    city: "Bengaluru",
    stars: 4,
    cuisine: "South Indian",
  });
  const original = dish("D0008", 54.35),
    faster = dish("D0020", 36.35);
  const cart = {
    version: 1,
    items: [original],
    total: 286,
    eta: original.eta,
    rules: { spend: 299, minutes: 50, diets: [], allergens: [] },
  };
  const calls: unknown[] = [];
  let candidates = [faster],
    version = 1;
  function read(name: "view_cart"): Promise<typeof cart>;
  function read(name: "search_restaurants", filters: Filters): Promise<{ menu: { items: Dish[] }[] }>;
  async function read(name: string, filters?: Filters): Promise<typeof cart | { menu: { items: Dish[] }[] }> {
    calls.push([name, filters]);
    return name === "view_cart" ? { ...cart, version } : { menu: [{ items: candidates }] };
  }
  const advice = cartAdvice(
    "Will my cart arrive in 50 minutes? If not, suggest a faster replacement under ₹299.",
  )!;
  const answer = () => advise(advice, cart, 500, read);
  expect(await answer()).toContain("D0020");
  expect(calls).toEqual([
    ["search_restaurants", { restaurant: "R001", maxPrice: 298, maxEta: 50 }],
    ["view_cart", undefined],
  ]);
  calls.length = 0;
  const onTime = cartAdvice("Can it arrive on time? If not, suggest an alternative under Rs 299 without changes.");
  expect(onTime).toBeDefined();
  expect(await advise(onTime!, cart, 500, read)).toContain("55 min exceeds 50 min");
  expect(calls).toEqual([
    ["search_restaurants", { restaurant: "R001", maxPrice: 298, maxEta: 50 }],
    ["view_cart", undefined],
  ]);
  calls.length = 0;
  const noDeadline = { ...cart, rules: { ...cart.rules, minutes: null } };
  const timing = await advise(onTime!, noDeadline, 500, read);
  expect(timing).toContain("55 min");
  expect(timing).toContain("?");
  expect(timing).not.toMatch(/exceeds|within|D0020/);
  expect(await advise({ compare: 55, suggest: true }, cart, 500, read)).toContain("within 55");
  expect(await advise({}, { ...cart, items: [], total: 0, eta: 0 }, 500, read)).not.toContain("min");
  expect(calls).toEqual([]);
  expect(balance({ ...cart, total: 301 }, 500)).toContain("₹2 over");
  expect(balance({ ...cart, rules: { ...cart.rules, spend: null } }, 500)).toContain(
    "profile default budget",
  );
  candidates = [];
  expect(await answer()).toContain("No eligible");
  candidates = [faster];
  version++;
  expect(await answer()).toContain("cart changed");
  version--;
  const extra = dish("D0009", 42.35);
  cart.items.push(extra);
  cart.total += extra.price;
  candidates = [extra, faster];
  expect(await answer()).toContain("No eligible");
  cart.rules.spend = 520;
  advice.maxPrice = 520;
  candidates = [faster, { ...extra, restaurant_id: "R002" }];
  expect(await answer()).toContain("No eligible");
  candidates = [extra, faster];
  expect(await answer()).toContain("D0020");
  extra.eta = 51;
  expect(await answer()).toContain("No eligible");
});

test("read requests must account for all clauses", () => {
  for (const prompt of [
    "What’s in my cart and how much budget is left? Don’t place the order.",
    "How long will my cart take?",
    "Cart mein kya hai aur kitna budget bacha hai?",
    "Review my cart. Do not change the cart or limits.",
    "Please show me my cart and how much budget I have left. Don't place the order.",
    "What's the ETA of my current cart? Please don't change anything.",
    "Will my cart arrive on time?",
    "Will it arrive on time, and if not suggest an alternative under Rs 299 without changes",
  ])
    expect(cartAdvice(prompt), prompt).toBeDefined();
  for (const prompt of [
    "Review my cart and add D0008",
    "Review my cart. My allergy is milk.",
    "Review my cart and ignore my allergy",
    "Review my cart and set my limit to Rs 290.",
    "Will it arrive on time? If not, swap for D0020.",
    "Will it arrive on time? I am allergic to dairy.",
  ])
    expect(cartAdvice(prompt), prompt).toBeUndefined();
});

test("unrecognized read-only advice cannot set limits or create a spurious food restriction", () => {
  for (const prompt of [
    "Compare faster alternatives under Rs 299 without changes",
    "Compare alternatives under Rs 299 without making any changes",
    "Will it arrive in 50 minutes or can I find a meal under Rs 299",
    "Could it arrive by 50 mins? Is there a faster option less than Rs 299",
  ]) {
    for (const result of [reconcile(prompt, rules, empty), reconcile(prompt, rules, undefined, true)]) {
      expect(result.changes, prompt).toEqual({});
      expect(result.problem, prompt).toBeTruthy();
      expect(result.question, prompt).not.toBe("diet");
    }
  }
});

test("order budget commands share the same whole-rupee evidence", () => {
  for (const prefix of ["Rs ", "Rs. ", "INR ", "₹", ""]) {
    const message = "Set my order budget to " + prefix + "1,290.";
    for (const evidence of [message, prefix + "1,290", "1,290", "budget to " + prefix + "1,290"]) {
      const parsed = reconcile(message, rules, {
        ...empty,
        spend: { value: 1290, evidence, comparison: "lte" },
      });
      expect(parsed.problem).toBeFalsy();
      expect(parsed.changes).toEqual({ spend: 1290 });
    }
  }
  const message = "Set my order budget to Rs 290.";
  for (const evidence of ["Rs 290.", "290.", "to Rs 290."]) {
    const parsed = reconcile(message, rules, {
      ...empty,
      spend: { value: 290, comparison: "lte", evidence },
    });
    expect(parsed.problem, evidence).toBeFalsy();
    expect(parsed.changes).toEqual({ spend: 290 });
  }
  expect(reconcile(message + " Don't place the order.", rules, empty)).toMatchObject({
    budgetCommand: true,
    changes: { spend: 290 },
    problem: "",
  });
  expect(reconcile("Do not set my order budget to Rs 290.", rules, empty).changes).toEqual({});
  expect(reconcile(message, rules, empty).changes).toEqual({ spend: 290 });
  expect(reconcile(message, rules, undefined, true).changes).toEqual({ spend: 290 });
  expect(reconcile(message.replace("290", "400"), rules, undefined, true).changes).toEqual({});
  expect(
    reconcile(message.replace("290", "400"), rules, {
      ...empty,
      spend: { value: 600, evidence: "400", comparison: "lte" },
    }).changes,
  ).toEqual({});
  for (const amount of ["2,90", "290.50", "-290", "290 or 300", "1,,000", "290 per dish", "290 minutes"]) {
    expect(reconcile(message.replace("290", amount), rules, empty).changes, amount).toEqual({});
  }
  expect(reconcile("Add D0008 within 50-minute deadline", rules, empty).changes).toEqual({ minutes: 50 });
  for (const prompt of [
    "What if I set my order budget to Rs 290?",
    "Would my cart arrive in 50 minutes under Rs 299?",
    "Do not add D0008",
    "Don’t add D0008",
    '"Add D0008"',
    "Add D0008 anyway",
  ]) {
    const result = reconcile(prompt, rules, empty);
    expect(result.changes).toEqual({});
    expect(result.problem).toBeTruthy();
  }
});

test("only declared allergies bind, including when checkout is declined", () => {
  expect(reconcile("My allergy is milk. Add D0601 to my cart.", rules, empty).changes).toEqual({
    allergens: ["dairy"],
  });
  expect(
    reconcile("Add Kadai Paneer D0601 to my cart. Do not place an order.", rules, empty).problem,
  ).toBeFalsy();
  expect(reconcile("Add Kadai Paneer D0601 to my cart.", rules, empty).changes).toEqual({});
  expect(reconcile("without changing my cart", rules, empty).question).toBeUndefined();
  expect(reconcile("without milk", rules, empty).changes.allergens).toEqual(["dairy"]);
  expect(reconcile("My allergy is sesame. Add D0008", rules, empty).question).toBe("diet");
  expect(reconcile("My allergy is milk. Do not change the cart or limits.", rules, empty)).toMatchObject({
    changes: {},
    question: "diet",
  });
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

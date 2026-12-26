import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { voiceJourney } from "./voice";
import { compound, receiptJourney } from "./receipt";
import dishes from "../twiggy_genie_v1/dishes.json" with { type: "json" };
import places from "../twiggy_genie_v1/restaurants.json" with { type: "json" };

const original = "Order something spicy under 300 that arrives in 30 minutes";
const contexts = new Map<
  string,
  { history: { user: string; genie: string }[]; receipt: { request?: { dish: string } } }
>();
const fixtures: Record<string, Record<string, unknown>> = {
  [compound]: { action: "preview" },
  continue: { action: "clarify" },
  "second one": { action: "clarify" },
  "Order D1807 under 300 and deliver to Whitefield": { action: "preview" },
  "Something tasty": { action: "suggest" },
  "A vegetarian lunch under 350": { action: "suggest", filters: { text: "lunch" } },
  "A dessert under 150": { action: "suggest", filters: { text: "dessert" } },
  "Suggest Chinese food without soy": { action: "suggest" },
  "Order from Missing Venue 999, something popular": { action: "preview" },
  [original]: { action: "suggest", filters: { minSpice: 4, maxPrice: 300 } },
  "Add it, and make it two": { action: "set", quantity: 2 },
  "Haan, 600 tak theek hai": { action: "limits", hinglish: true },
  "Swap one for something less spicy": { action: "swap" },
  "Make it three": { action: "set", quantity: 3 },
  "Add lemon rice too": { action: "add", filters: { text: "Lemon Rice" } },
  "Add it anyway": { action: "refuse" },
  "Preview my cart": { action: "preview" },
  "Show my cart": { action: "list" },
  "Make it two": { action: "set", quantity: 2 },
  "Make it one": { action: "set", quantity: 1 },
  "Where is my food?": { action: "track" },
  "Show me dessert places": {
    action: "list",
    restaurantName: "Dessert",
    filters: { cuisine: "Dessert", text: "dessert places", minSpice: 4 },
  },
  "Order 8 Masala Dosa (Large) from Sweet Corner 85": {
    action: "add",
    quantity: 8,
    restaurantName: "Sweet Corner 85",
    filters: { text: "Masala Dosa (Large)" },
    requestPreview: true,
  },
  "Office ke liye 8 Masala Dosa (Large) from Sweet Corner 85": {
    action: "add",
    quantity: 8,
    restaurantName: "Sweet Corner",
    filters: { text: "Masala Dosa", minSpice: 4, maxPrice: 85 },
  },
  "Raise my spending limit to 2200": { action: "limits" },
  "No soy": { action: "limits" },
  "Show snacks under ₹150 each": { action: "suggest" },
  "Add D2114 under 290": { action: "add", filters: { text: "D2114" } },
  "Add D2114 within 28 minutes": { action: "add", filters: { text: "D2114" } },
  "I am allergic to sesame": { action: "limits" },
};
const provider = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const { messages, tools, model } = JSON.parse(body);
  const { message, context } = JSON.parse(messages[1].content);
  if (context) contexts.set(message, context);
  const { name, strict, parameters } = tools[0].function;
  const extract = name === "extract_restrictions_v1";
  expect(strict).toBe(true);
  expect(model).toBe(extract ? "fixture-mini" : "fixture");
  if (
    message === "provider down" ||
    message === (extract ? "Add D2114 under 290" : "Add D2114 within 28 minutes")
  ) {
    res.writeHead(503).end();
    return;
  }
  const f = fixtures[message];
  const args = extract
    ? {
        spend: { value: null, comparison: null, evidence: null },
        minutes:
          message === original ? { value: 30, evidence: "30 minutes" } : { value: null, evidence: null },
        allergens: [],
        diet: null,
        dietEvidence: null,
        overrideEvidence: null,
        unresolved: [],
      }
    : {
        hinglish: false,
        quantity: null,
        source: null,
        restaurantName: null,
        destination: null,
        requestPreview: false,
        ...f,
        filters: {
          ...Object.fromEntries(parameters.properties.filters.required.map((k: string) => [k, null])),
          ...(f?.filters ?? {}),
        },
      };
  const call = { index: 0, function: { name, arguments: JSON.stringify(args) } };
  res.setHeader("Content-Type", "text/event-stream");
  res.write(
    "data: " +
      JSON.stringify({
        choices: [{ index: 0, finish_reason: "tool_calls", delta: { tool_calls: [call] } }],
      }) +
      "\n\n",
  );
  res.end("data: [DONE]\n\n");
});
test.beforeAll(async () => {
  await new Promise<void>((resolve) => provider.listen(3176, "127.0.0.1", resolve));
});
test.afterAll(() => {
  provider.close();
});
for (const width of [390, 1440])
  test("receipt, session isolation and idle reset " + width, async ({ page, browser }) => {
    test.setTimeout(90000);
    const url = new URL(process.env.DATABASE_URL!);
    if (url.hostname !== "127.0.0.1" || url.port !== "55432") throw Error("Disposable database required");
    const { login, origin, send } = await receiptJourney(page, width);
    expect(contexts.get(compound)?.history).toEqual([]);
    expect(contexts.get("continue")?.receipt.request?.dish).toBe("dal makhni");
    const history = contexts.get("Show my cart")!.history;
    expect(history.map((h) => h.user)).toEqual([
      "second one",
      "No",
      "Order D1807 under 300 and deliver to Whitefield",
      "No",
    ]);
    expect(history.every((h) => !!h.genie)).toBe(true);
    const other = await browser.newContext({ baseURL: origin });
    const sql = postgres(url.href);
    try {
      const signIn = async () => {
        const response = await other.request.post("/api/account/login", { headers: { origin }, data: login });
        expect(response.ok()).toBeTruthy();
        expect(await (await other.request.get("/api/genie")).json()).toEqual([]);
      };
      await signIn();
      const data = { id: randomUUID(), message: "Show my cart" };
      await other.request.post("/api/genie", { headers: { origin }, data });
      expect(contexts.get("Show my cart")?.history).toEqual([]);
      expect((await other.request.post("/api/genie", { headers: { origin }, data })).status()).toBe(409);
      await other.request.post("/api/account/logout", { headers: { origin }, data: {} });
      await signIn();
      expect((await (await page.request.get("/api/genie")).json()).length).toBeGreaterThan(4);
      await sql`UPDATE genie_turns SET started=now()-interval '31 minutes' WHERE owner=(SELECT id FROM users WHERE email=${login.email})`;
      await page.reload();
      await send("Show my cart", "272");
      expect(contexts.get("Show my cart")?.history).toEqual([]);
      expect(contexts.get("Show my cart")?.receipt.request).toBeUndefined();
      await expect(page.locator(".question")).toHaveCount(1);
    } finally {
      await sql.end();
      await other.close();
    }
  });
for (const width of [390, 1440])
  test("voice consent and fallback " + width, async ({ page }) => {
    test.setTimeout(90000);
    await voiceJourney(page, width);
  });
test("generic meal searches keep restrictions and identify substitutions", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
  await page.getByLabel("Password").fill(randomUUID());
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Diet").selectOption("veg");
  await page.getByLabel("Default budget").fill("500");
  await page.getByText("Save profile").click();
  const say = async (message: string) => {
    await page.getByLabel("Message", { exact: true }).fill(message);
    await page.getByText("Send message").click();
    await expect(page.locator(".question").last()).toHaveText(message);
    await expect(page.getByText("Send message")).toBeEnabled();
    await expect(page.locator(".total")).toContainText("₹0");
    return page.locator(".reply").last().innerText();
  };
  expect(await say("Something tasty")).toMatch(/What dish or cuisine/);
  expect(await say("A vegetarian lunch under 350")).toMatch(/^[^?]+\(D\d+\).*₹\d+/);
  const dessert = await say("A dessert under 150");
  const dish = dishes.find((d) => dessert.includes(d.id))!;
  expect(dish.price).toBeLessThan(150);
  expect(places.find((p) => p.id === dish.restaurant_id)?.cuisine).toBe("Desserts");
  expect(await say("Suggest Chinese food without soy")).toMatch(/No matching dish.*Try/);
  expect(await say("Order from Missing Venue 999, something popular")).toMatch(/No matching dish.*Try/);
});
for (const width of [390, 1440])
  test("Genie consent and recovery " + width, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/signup");
    await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
    await page.getByLabel("Password").fill(randomUUID());
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByLabel("Diet").selectOption("veg");
    await page.getByLabel("Allergens").fill("peanut");
    await page.getByLabel("Default budget").fill("500");
    await page.getByText("Save profile").click();
    const send = async (input: string, output: string) => {
      await page.getByLabel("Message", { exact: true }).fill(input);
      const button = page.getByText("Send message");
      await button.click();
      await expect(page.locator(".reply").last()).toContainText(output);
      await expect(button).toBeEnabled();
    };
    const view = async () =>
      (
        await page.request.post("/api/account/commerce", {
          headers: { origin: "http://127.0.0.1:3174" },
          data: { action: "view" },
        })
      ).json();
    await send(original, "D2114");
    expect(await view()).toMatchObject({
      cart: { rules: { spend: 299, minutes: 30 } },
      items: [],
      orders: [],
    });
    await page.reload();
    await expect(page.locator(".cart")).toContainText("under ₹300");
    await send("Add it, and make it two", "₹544 exceeds");
    expect(await view()).toMatchObject({
      items: [],
      total: 0,
      orders: [],
      cart: { rules: { spend: 299, minutes: 30 } },
    });
    await send("Haan, 600 tak theek hai", "Ho gaya");
    expect(await view()).toMatchObject({
      items: [{ id: "D2114", quantity: 2 }],
      total: 544,
      orders: [],
      cart: { rules: { spend: 600, minutes: 30 } },
    });
    if (width === 390) {
      await send("Preview my cart", "Over your default");
      expect((await view()).pending.summary).toMatchObject({
        total: 544,
        items: [{ id: "D2114", quantity: 2 }],
      });
      await page.reload();
      await send("No", "dismissed");
      expect((await view()).orders).toHaveLength(0);
    }
    await send("Swap one for something less spicy", "Masala Dosa (Large)");
    await send("Make it three", "Which dish");
    await send("Add lemon rice too", "peanut");
    await send("Add it anyway", "override");
    await send("Preview my cart", "Over your default");
    await send("Show my cart", "₹544");
    await send("yes", "fresh preview");
    await send("Preview my cart", "Over your default");
    await page.getByLabel("Quantity").first().fill("2");
    await page.getByRole("button", { name: "Remove" }).first().click();
    await expect(page.locator(".total")).toContainText("272");
    await send("yes", "fresh preview");
    await expect(page.locator(".cart")).not.toContainText("Order ID");
    await send("Make it two", "₹544");
    await send("Preview my cart", "Over your default");
    await page.reload();
    const request = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/genie"));
    await send("yes", "PLACED");
    const duplicate = await page.request.post("/api/genie", {
      headers: { origin: "http://127.0.0.1:3174" },
      data: (await request).postDataJSON(),
    });
    expect(duplicate.status()).toBe(409);
    expect((await view()).orders).toHaveLength(1);
    await send("Where is my food?", "Order ");
    await send("Show me dessert places", "Green Cafe 103");
    await expect(page.locator(".reply").last()).toContainText("Dosa Junction 7");
    await send("Office ke liye 8 Masala Dosa (Large) from Sweet Corner 85", "₹2176");
    expect(await view()).toMatchObject({ items: [], cart: { rules: { spend: 600, minutes: 30 } } });
    if (width === 390) await send("Order 8 Masala Dosa (Large) from Sweet Corner 85", "₹2176 exceeds");
    await send("Raise my spending limit to 2200", "₹2176");
    expect((await view()).items).toMatchObject([{ id: "D2118", quantity: 8 }]);
    if (width === 1440) await send("Preview my cart", "₹2176");
    await send("yes", "second time");
    await send("No, rehne do", "dismissed");
    await send("provider down", "interrupted");
    await expect(page.locator(".total")).toContainText("2176");
    await expect(page.locator(".cart").getByText(/Order ID /)).toHaveCount(1);
    await expect(page.locator(".review")).toHaveCount(0);
    await send("No soy", "Restrictions applied");
    await send("Show snacks under ₹150 each", "Order limit");
    expect((await view()).cart.rules.spend).toBe(2200);
    await send("Add D2114 under 290", "interrupted");
    await send("Add D2114 within 28 minutes", "interrupted");
    expect(await view()).toMatchObject({
      total: 2176,
      cart: { rules: { spend: 289, minutes: 28, allergens: ["soy"] } },
    });
    await send("I am allergic to sesame", "can’t verify");
    await page.reload();
    await send("Make it two", "can’t verify");
    await page.getByText("Save dietary preferences").click();
    await expect(page.getByLabel("Allergens")).toHaveValue(/soy/);
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.locator(".total")).toContainText("2176");
  });

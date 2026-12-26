import { test, expect, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { voiceJourney } from "./voice";
import { refusedQuantity } from "./purchase";
import { compound, receiptJourney } from "./receipt";
import dishes from "../twiggy_genie_v1/dishes.json" with { type: "json" };
import places from "../twiggy_genie_v1/restaurants.json" with { type: "json" };

const original = "Order something spicy under 300 that arrives in 30 minutes";
const reviewOnly = "Please review my cart; don't place the order yet.";
const typo = "order it to benguluru";
const remaining = "What's currently in my cart and how much of my budget is left? Don't place the order.";
const replacement =
  "Can my current cart arrive within my 50-minute limit? If not, suggest a suitable alternative under Rs 299 without changing the cart or placing an order.";
const eta = "How long is my current cart expected to take? Please do not change the cart or limits.";
const setBudget = "Set my order budget to Rs 290.";
const budgetOnly = "Set my order budget to Rs 600. Don't place the order.";
const namedPaneer = "Add Kadai Paneer D0601 from Dosa Co 25 to my cart.";
const paneerById = "Add Kadai Paneer D0601 to my cart.";
const paneerInParens = "Add Kadai Paneer (D0601) to my cart.";
const noOrder = " Do not place an order.";
const milk = "My allergy is milk. Add D0601 to my cart.";
const milkWithName = "My allergy is milk. " + paneerInParens + noOrder;
const addDosa = "Add D0008 to my cart.";
const wrongPlace = "Add Kadai Paneer D0601 from Chaat Hub 1 to my cart.";
const chicken = "Add D0903 to my cart.";
const removeDosa = "Remove D0008 from my cart.";
const contexts = new Map<
  string,
  { history: { user: string; genie: string }[]; receipt: { request?: { dish: string } } }
>();
const fixtures: Record<string, Record<string, unknown>> = {
  [remaining]: { action: "preview", requestPreview: true },
  [eta]: { action: "set", quantity: 2 },
  [replacement]: { action: "swap", filters: { text: "D0020" }, requestPreview: true },
  [setBudget]: { action: "preview", requestPreview: true },
  [budgetOnly]: { action: "limits" },
  [namedPaneer]: { action: "add", filters: { text: "Kadai Paneer" }, restaurantName: "Dosa Co 25" },
  [paneerById]: { action: "add", filters: { text: "D0601" } },
  [paneerInParens + noOrder]: { action: "add", filters: { text: "D0604" }, requestPreview: true },
  [namedPaneer + noOrder]: { action: "add", filters: { text: "D0604" }, requestPreview: true },
  [wrongPlace]: { action: "add", filters: { text: "D0601" } },
  [milk]: { action: "add", filters: { text: "D0601" } },
  [milkWithName]: { action: "add", filters: { text: "D0604" }, requestPreview: true },
  [chicken]: { action: "add", filters: { text: "D0903" } },
  [addDosa]: { action: "add", filters: { text: "D0008" } },
  [addDosa + noOrder]: { action: "add", filters: { text: "D0008" }, requestPreview: true },
  [removeDosa]: { action: "remove", source: "D0008" },
  "Suggest Masala Dosa under 300": { action: "suggest", filters: { text: "Masala Dosa" } },
  "ok dosa": { action: "clarify" },
  "order me a dosa": { action: "preview" },
  "masala dosa large": { action: "clarify" },
  [typo]: { action: "preview", destination: "Benguluru" },
  "Order D0008 for delivery to Bengaluru city centre": { action: "preview" },
  "Order D0008 for delivery to Benguluru": { action: "preview", destination: "Bengaluru" },
  "Order D0008 for delivery to Whitefield, Bengaluru": { action: "preview", destination: "Bengaluru" },
  [reviewOnly]: { action: "preview", requestPreview: true },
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
        allergens:
          message === paneerInParens + noOrder || message === milkWithName
            ? [{ name: "dairy", evidence: "Paneer" }]
            : [],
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
for (const width of [390, 1440]) {
  test("Benguluru correction resumes the dosa order without changing Profile " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { send, view } = await startDosaTest(page);
    await send("Suggest Masala Dosa under 300", "Masala Dosa");
    await send("ok dosa", "Which dish");
    await send("order me a dosa", "Masala Dosa (Large)");
    await send("masala dosa large", "Reply yes");
    await send(typo, "Bengaluru city centre");
    await expect(page.locator(".reply").last()).not.toContainText("confirm the map");
    expect((await view()).pending).toBeNull();
    await page.goto("/profile");
    await expect(page.getByText(/Using Bengaluru city centre/)).toBeVisible();
    await expect(page.getByLabel("I confirm")).toHaveCount(0);
    await page.getByRole("button", { name: "Save profile" }).click();
    await send("continue", "Reply yes");
    expect(await view()).toMatchObject({
      items: [{ id: "D2118", quantity: 1 }],
      cart: { rules: { spend: 299 } },
      pending: { summary: { address: "Bengaluru city centre" } },
      orders: [],
    });
  });

  test("cart review with explicit non-consent stays read-only " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { send, view } = await startDosaTest(page);
    await page.getByLabel("Dish name or ID").fill("D0008");
    await page.getByRole("button", { name: "Search menu" }).click();
    await page.getByRole("button", { name: "Add D0008" }).click();
    await expect(page.locator(".total")).toContainText("286");
    const before = await view();
    await send(reviewOnly, "1 × Masala Dosa (Regular)");
    await expect(page.locator(".reply").last()).toContainText("₹286");
    await expect(page.locator(".thread article").last()).not.toContainText(
      /preview_order|place_order|add_to_cart/,
    );
    expect(await view()).toEqual(before);
    await send("Preview my cart", "Reply yes");
    await send(reviewOnly.replace("don't", "do not"), "₹286");
    await send("Yes", "fresh preview");
    expect(await view()).toEqual(before);
  });
}

async function startDosaTest(page: Page) {
  await page.goto("/signup");
  const login = { email: randomUUID() + "@example.org", password: randomUUID() };
  await page.getByLabel("Email address").fill(login.email);
  await page.getByLabel("Password").fill(login.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Diet").selectOption("veg");
  await page.getByLabel("Default budget").fill("500");
  await page.getByRole("button", { name: "Save profile" }).click();
  const send = async (message: string, expected: string) => {
    const button = page.getByRole("button", { name: "Send message" });
    await expect(button).toBeEnabled();
    await page.getByLabel("Message", { exact: true }).fill(message);
    await button.click();
    await expect(page.locator(".question").last()).toHaveText(message);
    await expect(button).toBeEnabled();
    expect(await page.locator(".reply").last().innerText()).toContain(expected);
  };
  const view = async () =>
    (
      await page.request.post("/api/account/commerce", {
        headers: { origin: new URL(page.url()).origin },
        data: { action: "view" },
      })
    ).json();
  return { send, view, login };
}

async function cartCase(
  page: Page,
  width: number,
  options: { empty?: boolean; minutes?: number; milk?: boolean } = {},
) {
  await page.setViewportSize({ width, height: 900 });
  const { send, view, login } = await startDosaTest(page);
  await expect(page.getByLabel("Message", { exact: true })).toBeEnabled();
  const post = async (action: string, data: object) => {
    const response = await page.request.post("/api/account/" + action, {
      data,
      headers: { origin: new URL(page.url()).origin },
    });
    expect(response.ok()).toBeTruthy();
    return response.json();
  };
  const profile = (allergens: string[]) =>
    post("profile", { diet: "veg", budget: 500, city: "Bengaluru", location: null, allergens });
  if (options.milk) await profile(["milk"]);
  const edit = async (quantity: number) =>
    post("commerce", {
      action: "edit",
      version: (await view()).cart.version,
      changes: [{ id: "D0008", quantity }],
    });
  if (!options.empty) await edit(1);
  const limit = async (spend: number) =>
    post("commerce", {
      action: "restrict",
      spend,
      minutes: options.minutes,
      version: (await view()).cart.version,
    });
  await limit(299);
  await page.reload();
  const before = await view();
  expect(before).toMatchObject({
    cart: { rules: { spend: 299, allergens: [] } },
    pending: null,
    orders: [],
    items: options.empty ? [] : [{ id: "D0008", quantity: 1 }],
    total: options.empty ? 0 : 286,
  });
  const reload = async (expected: object) => {
    await page.reload();
    expect(await view()).toEqual(expected);
  };
  return { send, view, before, reload, edit, limit, profile, post, login };
}

for (const width of [390, 1440]) {
  for (const [prompt, answer] of [
    [remaining, "₹13 left"],
    [replacement, "D0020"],
    [eta, "55 min"],
    ["Please show my cart and how much budget I have left. Don't place the order.", "₹13 left"],
    ["Will it arrive on time, and if not suggest an alternative under Rs 299 without changes", "D0020"],
    ["What's the ETA of my current cart? Please don't change anything.", "55 min"],
  ]) {
    test("cart advice " + width + " " + prompt, async ({ page }) => {
      const { send, view, before, reload } = await cartCase(page, width, {
        minutes: prompt === remaining ? undefined : 50,
      });
      expect(Math.ceil(before.eta)).toBe(55);
      if (prompt === remaining) await send("Preview my cart", "Reply yes");
      await send(prompt, answer);
      const reply = page.locator(".reply").last();
      if (answer === "₹13 left") {
        await expect(reply).toContainText("1 × Masala Dosa (Regular)");
        await expect(reply).toContainText("₹286");
        await expect(reply).toContainText("₹299");
      }
      if (answer === "D0020") {
        await expect(reply).toContainText(/55 min.*50/);
        await expect(reply).toContainText(/D0020.*₹286.*37 min/);
      }
      expect(await view()).toEqual(before);
      await send("Yes", "fresh preview");
      await reload(before);
      if (prompt === eta) {
        await page.getByRole("button", { name: "Preview order" }).click();
        await expect(page.locator(".feedback")).toContainText("50 minute limit");
        expect(await view()).toEqual(before);
      }
    });
  }
  test("order budget changes only the saved cap " + width, async ({ page }) => {
    const { send, before, reload } = await cartCase(page, width, { minutes: 60 });
    await send(setBudget, "₹4 left");
    await expect(page.locator(".reply").last()).toContainText("₹290");
    await reload({
      ...before,
      cart: {
        version: before.cart.version + 1,
        rules: { ...before.cart.rules, spend: 290 },
      },
    });
    await page.getByText(/Order limits/).click();
    await expect(page.getByLabel("Max total")).toHaveValue("290");
    await page.goto("/profile");
    await expect(page.getByLabel("Default budget")).toHaveValue("500");
  });

  test("a budget change with a checkout veto never resumes a blocked edit " + width, async ({ page }) => {
    const { send, before, reload } = await cartCase(page, width);
    await send("Make it two", "₹572 exceeds");
    await send(budgetOnly, "₹314 left");
    await expect(page.locator(".thread article").last()).not.toContainText(
      /add_to_cart|preview_order|place_order/,
    );
    await send("Yes", "fresh preview");
    await reload({
      ...before,
      cart: { version: before.cart.version + 1, rules: { ...before.cart.rules, spend: 600 } },
    });
  });

  test("saved milk refusal and profile recovery " + width, async ({ page }) => {
    const { send, view, before, profile, limit, reload, edit, login, post } = await cartCase(page, width, {
      empty: true,
      milk: true,
    });
    await page.getByLabel("Dish name or ID").fill("D0601");
    await page.getByRole("button", { name: "Search menu" }).click();
    await page.getByRole("button", { name: "Add D0601" }).click();
    await expect(page.locator(".feedback")).toContainText("contains dairy");
    // Exercise both orders so each wording is also the first turn of a fresh session.
    const prompts = [namedPaneer, namedPaneer + noOrder];
    for (const prompt of width === 390 ? prompts : prompts.reverse()) {
      await send(prompt, "contains dairy");
      await expect(page.locator(".reply").last()).toContainText("D0601");
      await expect(page.locator(".thread article").last()).toContainText("get_menu");
      await reload(before);
    }
    await profile([]);
    await limit(600);
    await send(addDosa, "₹286");
    expect(await view()).toMatchObject({
      items: [{ id: "D0008", quantity: 1 }],
      total: 286,
      orders: [],
      pending: null,
      cart: { rules: { spend: 600, allergens: [] } },
    });
    await edit(0);
    await post("logout", {});
    await post("login", login);
    await page.reload();
    await send(addDosa, "₹286");
    expect(await view()).toMatchObject({
      items: [{ id: "D0008", quantity: 1 }],
      total: 286,
      pending: null,
      orders: [],
    });
  });

  test("named dish ID without a venue distinguishes a dish from an allergy " + width, async ({ page }) => {
    const { send, view, profile, before, reload } = await cartCase(page, width, { empty: true, milk: true });
    for (const prompt of [paneerById, paneerInParens + noOrder]) {
      await send(prompt, "contains dairy");
      await expect(page.locator(".reply").last()).toContainText("D0601");
      await expect(page.locator(".thread article").last()).toContainText("get_menu");
      await reload(before);
    }
    // The extractor mistakes the dish name for a restriction and the planner proposes D0604.
    await profile([]);
    await send(paneerInParens + noOrder, "₹272");
    expect(await view()).toMatchObject({
      items: [{ id: "D0601", quantity: 1 }],
      cart: { rules: { allergens: [] } },
      orders: [],
      pending: null,
    });
  });

  test("milk declared alongside a named dish still binds " + width, async ({ page }) => {
    const { send, view } = await cartCase(page, width, { empty: true });
    await send(milkWithName, "contains dairy");
    expect(await view()).toMatchObject({
      items: [],
      orders: [],
      pending: null,
      cart: { rules: { allergens: ["dairy"] } },
    });
  });

  test("chat milk persists across profile save and login " + width, async ({ page }) => {
    const { send, view, before, profile, limit, reload, post, login, edit } = await cartCase(page, width, {
      empty: true,
    });
    await send(milk, "contains dairy");
    await expect(page.locator(".reply").last()).toContainText("Profile");
    await send("Add it anyway", "override");
    await reload({
      ...before,
      cart: {
        version: before.cart.version + 1,
        rules: { ...before.cart.rules, allergens: ["dairy"] },
      },
    });
    await profile([]);
    await limit(600);
    for (const fresh of [false, true]) {
      if (fresh) {
        await post("logout", {});
        await post("login", login);
        await page.reload();
      }
      await send(namedPaneer, "contains dairy");
      await send(addDosa, "₹286");
      expect(await view()).toMatchObject({
        items: [{ id: "D0008", quantity: 1 }],
        total: 286,
        orders: [],
        pending: null,
        cart: { rules: { spend: 600, allergens: ["dairy"] } },
      });
      await edit(0);
    }
  });

  test("exact IDs, conflicting venue and scoped non-consent " + width, async ({ page }) => {
    const { send, view, before, reload, limit } = await cartCase(page, width, { empty: true });
    await send(chicken, "veg diet");
    await send(wrongPlace, "?");
    await reload(before);
    await limit(600);
    await send(addDosa + noOrder, "₹286");
    expect(await view()).toMatchObject({
      items: [{ id: "D0008", quantity: 1 }],
      total: 286,
      orders: [],
      pending: null,
    });
  });

  test("refused quantity recovers after chat and external updates " + width, async ({ page }) => {
    const { send, view, before, edit } = await cartCase(page, width);
    await refusedQuantity(page);
    expect(await view()).toEqual(before);
    await send(removeDosa, "₹0");
    const feedback = page.locator(".feedback");
    await expect(feedback).not.toContainText("exceeds");
    await expect(page.locator(".total")).toContainText("₹0");
    await send(addDosa, "₹286");
    await expect(feedback).not.toContainText("exceeds");
    await refusedQuantity(page);
    await edit(0);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.locator(".total")).toContainText("₹0");
    await expect(feedback).not.toContainText("exceeds");
    expect(await view()).toMatchObject({ items: [], total: 0, pending: null, orders: [] });
  });

  test("manual filters and delayed edit feedback " + width, async ({ page }) => {
    const { view, edit } = await cartCase(page, width);
    await page.getByLabel("Dish name or ID").fill("Masala Dosa");
    await page.getByRole("combobox", { name: "Diet" }).selectOption("yes");
    await page.getByText("Spice, price, rating & delivery").click();
    await page.getByLabel("Max price").fill("298");
    await page.getByLabel("Max ETA").fill("50");
    await page.getByRole("button", { name: "Search menu" }).click();
    await expect(page.getByRole("button", { name: "Add D0020" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add D0008" })).toHaveCount(0);
    const held = Promise.withResolvers<void>(),
      release = Promise.withResolvers<void>();
    await page.route("**/api/account/commerce", async (route) => {
      if (route.request().postDataJSON().action !== "edit") return route.continue();
      const response = await route.fetch();
      expect(response.status()).toBe(400);
      held.resolve();
      await release.promise;
      await route.fulfill({ response });
    });
    await page.getByLabel("Quantity").fill("2");
    await page.getByRole("button", { name: "Update", exact: true }).click();
    await held.promise;
    try {
      await edit(0);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(page.locator(".total")).toContainText("₹0");
    } finally {
      release.resolve();
    }
    await expect(page.getByRole("button", { name: "Search menu" })).toBeEnabled();
    await expect(page.locator(".feedback")).not.toContainText("exceeds");
    expect(await view()).toMatchObject({ items: [], total: 0, pending: null, orders: [] });
  });
}

test("a lost edit response restores the saved quantity even when a focus poll finishes first", async ({ page }) => {
  const { view, before } = await cartCase(page, 390);
  const name = page.getByLabel("Dish name or ID");
  await name.fill("unsubmitted search");
  let recovering = false;
  await page.route("**/api/account/commerce", async (route) => {
    const { action } = route.request().postDataJSON();
    if (action === "edit") {
      recovering = true;
      return route.abort();
    }
    if (recovering && action === "view") {
      recovering = false;
      const poll = page.waitForResponse(
        (r) => r.url().endsWith("/commerce") && r.request().postDataJSON().action === "view",
      );
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await poll;
    }
    await route.continue();
  });
  const quantity = page.getByLabel("Quantity");
  await quantity.fill("2");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.locator(".feedback")).toContainText("Could not connect");
  await expect(quantity).toHaveValue("1");
  await expect(name).toHaveValue("unsubmitted search");
  expect(await view()).toEqual(before);
});

test("an old advice parsing error can expire without clearing a real allergy", async ({ page }) => {
  const url = new URL(process.env.DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.port !== "55432") throw Error("Disposable database required");
  const { send, view, login, profile, limit } = await cartCase(page, 390, { empty: true, milk: true });
  await send(replacement, "empty");
  await send(namedPaneer, "contains dairy");
  const sql = postgres(url.href);
  try {
    await sql`UPDATE genie_turns SET state = state || '{"question":"diet"}'::jsonb
      WHERE owner=(SELECT id FROM users WHERE email=${login.email}) AND request IN (${replacement}, ${namedPaneer})`;
  } finally {
    await sql.end();
  }
  await profile([]);
  await limit(600);
  await page.reload();
  await send(addDosa, "₹286");
  await send(typo, "Bengaluru city centre");
  await send("continue", "Reply yes");
  expect(await view()).toMatchObject({
    items: [{ id: "D0008", quantity: 1 }],
    pending: { summary: { address: "Bengaluru city centre" } },
    orders: [],
  });
  await send("No", "Confirmation dismissed");
  await send("I am allergic to sesame", "can’t verify");
  await send(replacement, "D0020");
  await profile([]);
  await page.reload();
  await send("Make it two", "can’t verify");
  expect(await view()).toMatchObject({
    items: [{ id: "D0008", quantity: 1 }],
    total: 286,
    orders: [],
    pending: null,
  });
});

test("a misspelled city needs confirmation before adding to an empty cart", async ({ page }) => {
  const { send, view } = await startDosaTest(page);
  await send("Order D0008 for delivery to Benguluru", "Bengaluru city centre");
  expect(await view()).toMatchObject({ items: [], pending: null, orders: [] });
  await send("continue", "Reply yes");
  expect(await view()).toMatchObject({
    items: [{ id: "D0008", quantity: 1 }],
    pending: { summary: { address: "Bengaluru city centre" } },
    orders: [],
  });
});

test("an explicit saved city centre works without a separate address", async ({ page }) => {
  const { send, view } = await startDosaTest(page);
  await send(reviewOnly.replace("'", "’"), "cart is empty");
  await send("Order D0008 for delivery to Bengaluru city centre", "Reply yes");
  expect(await view()).toMatchObject({
    total: 286,
    pending: { summary: { address: "Bengaluru city centre" } },
    orders: [],
  });
});

test("continue cannot substitute the city centre for a specific address", async ({ page }) => {
  const { send, view } = await startDosaTest(page);
  await send("Order D0008 for delivery to Whitefield, Bengaluru", "Update Profile");
  await send("continue", "coordinates");
  expect(await view()).toMatchObject({ items: [], pending: null, orders: [] });
  await page.getByLabel("Draft receipt").getByRole("link").click();
  await expect(page.getByText(/Enter a delivery address above/)).toBeVisible();
  await page.getByLabel("Delivery address").fill("Whitefield, Bengaluru");
  await expect(page.getByLabel("I confirm")).toBeVisible();
});
for (const width of [390, 1440])
  test("receipt, session isolation and idle reset " + width, async ({ page, browser }) => {
    test.setTimeout(90000);
    const url = new URL(process.env.DATABASE_URL!);
    if (url.hostname !== "127.0.0.1" || url.port !== "55432") throw Error("Disposable database required");
    const { login, origin, send } = await receiptJourney(page, width);
    expect(contexts.get(compound)?.history).toEqual([]);
    expect(contexts.get("continue")?.receipt.request?.dish).toBe("dal makhni");
    // Cart reads bypass the model. Inspect the next planner request to verify
    // that a locally answered question still counts toward the four exchanges.
    const probe = "Something tasty";
    expect(contexts.has("Show my cart")).toBe(false);
    await send(probe, "What dish or cuisine");
    const history = contexts.get(probe)!.history;
    expect(history.map((h) => h.user)).toEqual([
      "No",
      "Order D1807 under 300 and deliver to Whitefield",
      "No",
      "Show my cart",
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
      const data = { id: randomUUID(), message: probe };
      await other.request.post("/api/genie", { headers: { origin }, data });
      expect(contexts.get(probe)?.history).toEqual([]);
      expect((await other.request.post("/api/genie", { headers: { origin }, data })).status()).toBe(409);
      await other.request.post("/api/account/logout", { headers: { origin }, data: {} });
      await signIn();
      expect((await (await page.request.get("/api/genie")).json()).length).toBeGreaterThan(4);
      await sql`UPDATE genie_turns SET started=now()-interval '31 minutes' WHERE owner=(SELECT id FROM users WHERE email=${login.email})`;
      await page.reload();
      contexts.delete(probe);
      await send(probe, "What dish or cuisine");
      expect(contexts.get(probe)?.history).toEqual([]);
      expect(contexts.get(probe)?.receipt.request).toBeUndefined();
      await expect(page.locator(".question")).toHaveCount(1);
      await send("Show my cart", "272");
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

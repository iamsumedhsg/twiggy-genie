import { test, expect, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { dialogue, recall } from "../lib/agents/receipt";
import { compoundRequest } from "../lib/agents/compound";
import { socialAnswer } from "../lib/agents/dialogue";
import { dishAnswer } from "../lib/agents/dish-answers";
import { basketRequest } from "../lib/agents/basket-request";

const revisit = "Show my original suggestion again";

const original = "Order something spicy under 300 that arrives in 30 minutes";
const rainySnack = "toh kuch chatpata under 150 rupees";
const warm = "toh kuch garam ho jaye";
const alternate = "nhi kuch aur";
const heat = "aaj badi garmi hai";
const confused = "nah yeh kya hai";
const craving = "kuch thanda peene ka mann hai";
const acceptSearch = "haan dekh under 150";
const snack = "toh kuch chatpata ho jaye";
const offer = "kuch garam khaane ka mann hai";
const hungry = "mujhe bhuk la rahi hai zor se";
const more = "nhi kuch aurr dikhao";
const party = "party hai";
const rankings = new Map<string, { name: string; id: string }[]>();
const contexts = new Map<string, {
  history: { user: string; genie: string }[];
  cart?: { total: number };
  receipt?: { total: number };
}>();
const fixtures: Record<string, Record<string, unknown>> = {
  "Suggest Lemon Rice": {action:"suggest", filters:{text:"Lemon Rice"}},
  [hungry]: {action:"add", requestPreview:true, quantity:1, hinglish:true, filters:{text:"D2114"}},
  [more]: {action:"add", requestPreview:true, hinglish:true},
  [party]: {action:"suggest"},
  "do kar do": {action:"set", quantity:2},
  "haan find something under 300": {action:"suggest", cravings:["filling"]},
  [offer]: {action:"add", requestPreview:true, cravings:["warm"], hinglish:true},
  [craving]: {action:"suggest", cravings:["cold","drink"], hinglish:true},
  [snack]: { action: "suggest", cravings: ["tangy"], hinglish: true },
  "bilkul": { action: "add", quantity: 1, requestPreview: true, cravings: ["warm"], hinglish: true },
  "ek pav bhaji": { action: "clarify", hinglish: true },
  [acceptSearch]: {action: "suggest", hinglish: true, cravings: ["cold"]},
  [warm]: { action: "suggest", cravings: ["warm"], hinglish: true, filters: { text: "garam" } },
  [alternate]: { action: "suggest", another: true, hinglish: true },
  "Budget under 150 rupees": { action: "limits" },
  [rainySnack]: { action: "suggest", hinglish: true, filters: { minSpice: 4, maxPrice: 150 } },
  "Cancel it": { action: "cancel" },
  "Aur batao": { action: "clarify" },
  "maybe later": { action: "clarify" },
  "Hi, add D2114": { action: "add", filters: { text: "D2114" } },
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
let offlineRequests: string[] | undefined;
let fault: { role: string; status: number; after?: string; exhaust?: () => Promise<void>; calls: string[] } | undefined;
const provider = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const { messages, tools, model, stream } = JSON.parse(body);
  const { message, context } = JSON.parse(messages[1].content);
  if (fault) {
    const role = tools?.[0].function.name ?? (stream ? "casual" : "router");
    const first = !fault.calls.includes(role);
    fault.calls.push(role);
    if (first && role === fault.role) {
      await fault.exhaust?.();
      if (fault.after) res.setHeader("Retry-After", fault.after);
      res.writeHead(fault.status).end("data: {broken\n\n");
      return;
    }
  }
  if (offlineRequests) {
    offlineRequests.push(message);
    res.writeHead(429).end();
    return;
  }
  expect(context.history).toBeInstanceOf(Array);
  expect(context.cart.items).toBeInstanceOf(Array);
  expect(context.cart.total).toEqual(expect.any(Number));
  if (!stream) {
    expect(tools).toBeUndefined();
    expect(JSON.parse(body).tool_choice).toBeUndefined();
    const json = (value: object) => res.end(JSON.stringify({
      choices: [{finish_reason: "stop", message: {content: JSON.stringify(value)}}],
    }));
    if (req.url === "/groq/chat/completions") {
      expect(model).toBe("casual-fixture");
      if (message === "router busy") { res.writeHead(429).end(); return; }
      if (message === "classifier unavailable") {
        res.writeHead(503).end();
        return;
      }
      const social = ["hello", heat, "aaj bohot thand hai", "baaris ho rahi hai",
        "Hey Genie, how are you?", "thanks!", "bye", "Tell me a joke"];
      if (message === "I prefer idli") {
        json({intent:"food", language:"English", answer:"other", likes:["idli"],tone:"formal"});
        return;
      }
      const hint = message === "Bhai bahut bhuk lagi hai" || message === hungry ? "hungry" : message === heat ? "cool" :
        message === "aaj bohot thand hai" ? "warm" : [party, "4 log", "6 log"].includes(message) ? "party" :
        message === "तबीयत ठीक नहीं है" ? "gentle" : null;
      const intent = social.includes(message) || message === "bilkul" ? "casual" : [craving, offer, snack].includes(message) ? "food" :
        [confused, "Aur batao", "maybe later"].includes(message) ? "ambiguous" : "shopping";
      const language = message === "तबीयत ठीक नहीं है" ? "Hindi" : ["Bhai bahut bhuk lagi hai", hungry, more, party, "4 log", "6 log", "do kar do", "woh wala", "dusra wala", heat, craving, confused, snack, offer, "bilkul", "Aur batao", "aaj bohot thand hai", "baaris ho rahi hai",
        "Haan, 600 tak theek hai", warm, alternate, acceptSearch, rainySnack].includes(message) ? "Hinglish" : "English";
      if (message === acceptSearch) expect(context.recommendation.cravings).toContain("drink");
      json({intent, language, hint, another: message === more,
        people: message.endsWith(" log") ? Number(message[0]) : null, answer: message === "bilkul" ? "accept" : message === snack ? "search" : "other"});
      return;
    }
    expect(req.url).toBe("/v1/chat/completions");
    expect(model).toBe("fixture");
    expect(["food", "ambiguous"]).toContain(context.intent);
    contexts.set(message, context);
    const reply = message === offer ? "Garam options dekhu?" : message === craving ? "Kuch thanda dekhu?" : message === "Aur batao"
      ? "Kaunsi dish chahiye?" : message === confused ? "Kis cheez ki baat kar rahe ho?" : "Which dish do you mean?";
    json({reply, drink: message === craving, offeredSearch: [offer, craving].includes(message)});
    return;
  }
  if (context) contexts.set(message, context);
  if (req.url === "/groq/chat/completions") {
    if (message === "aaj bohot thand hai") expect(messages[0].content).toContain("Roman Hindi");
    expect(req.headers.authorization).toBe("Bearer fixture-groq");
    expect(model).toBe("casual-fixture");
    expect(tools).toBeUndefined();
    expect(JSON.parse(body).tool_choice).toBeUndefined();
    const reply = message === "bye" ? { tool_calls: [{function: {name:"place_order"}}] } : {};
    expect(JSON.parse(body).stream).toBe(true);
    res.setHeader("Content-Type", "text/event-stream");
    res.write('data: {"choices":[{"delta":{"content":"Hi "}}]}\n\n');
    res.write("data: " + JSON.stringify({choices:[{finish_reason:"stop", delta:{content:"there!", ...reply}}]}) + "\n\n");
    res.end("data: [DONE]\n\n");
    return;
  }
  expect(req.url).toBe("/v1/chat/completions");
  expect(JSON.parse(body).tool_choice).toBe("auto");
  const { name, strict, parameters } = tools[0].function;
  if (message === "Add D2114 please") { res.writeHead(504).end(); return; }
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
  const f = message === revisit
    ? fixtures[context.history.find((turn: {opening?: boolean}) => turn.opening)?.user]
    : fixtures[message];
  if (name === "recommend_v1") rankings.set(message, context.candidates);
  const args = name === "recommend_v1" ? {
    id: message === snack ? context.candidates.find((d: {name: string}) => d.name.startsWith("Pav Bhaji")).id :
      message === warm ? context.candidates.at(-1).id :
      message === alternate ? "D9999" : context.candidates[0].id,
    question: message === warm ? "Thand mein {dish} kaisa rahega?" :
      message === alternate ? "Your order is confirmed" : "How about {dish}?",
  } : extract
    ? {
        spend: message.endsWith("under 150 rupees") ? { value: 150, comparison: "lt", evidence: "under 150 rupees" }
          : { value: null, comparison: null, evidence: null },
        minutes:
          message === original ? { value: 30, evidence: "30 minutes" } : { value: null, evidence: null },
        allergens: [],
        diet: null,
        dietEvidence: null,
        overrideEvidence: null,
        unresolved: [],
      }
    : {
        cravings: [],
        another: false,
        action: "clarify",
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
  if (message === rainySnack) {
    res.write("data: " + JSON.stringify({
      choices: [{ index: 0, finish_reason: "tool_calls", delta: { content: "", role: "assistant" } }],
      usage: { prompt_tokens: 1300, completion_tokens: 350 },
    }) + "\n\n");
  }
  res.end("data: [DONE]\n\n");
});
test.beforeAll(async () => {
  await new Promise<void>((resolve) => provider.listen(3176, "127.0.0.1", resolve));
});
test.afterAll(() => {
  provider.close();
});
async function startDosaTest(page: Page, diet = "veg", allergy = "") {
  await page.goto("/signup");
  const login = { email: randomUUID() + "@example.org", password: randomUUID() };
  await page.getByLabel("Email address").fill(login.email);
  await page.getByLabel("Password").fill(login.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Diet").selectOption(diet);
  if (allergy) await page.getByLabel("Allergens").fill(allergy);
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

test("compound shortcuts reject mixed instructions and extra restrictions", () => {
  for (const message of ["Don't add one D2114 but don't check out", "Add D2114 if safe but don't check out",
    "Add D2114 without peanuts but don't check out", "Make it two but don't check out?",
    "Suggest two mild dishes under ₹300 without dairy, just show me the options."])
    expect(compoundRequest(message)).toBeUndefined();
  expect(socialAnswer("I'm allergic to peanuts. Tell me a joke.")).toBeUndefined();
  expect(basketRequest("Hey, dinner for 4, 2 Jain and 2 veg without peanuts. Show me the plan first.", [], 500)).toBeUndefined();
  expect(dishAnswer("Don't add anything. Which dish is the cheapest and add it?", [])).toBeUndefined();
});

test("compound social requests answer the ask without searching", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  for (const [message, expected] of [
    ["Hey Genie, I just got home after a long day. How are you doing?", "I'm doing well"],
    ["Work was exhausting, can you cheer me up with a joke?", "two-tired"],
    ["Hey Genie, I'm bored. Tell me a joke and keep it short.", "two-tired"],
    ["Arre bhai, kya haal hai? Main toh ekdum badhiya hoon.", "main bhi badhiya"],
    ["Bhai, aaj ka din badiya tha, tu kaisa hai?", "main bhi badhiya"],
    ["Aaj baarish ho rahi hai aur mood mast hai, ek joke suna na.", "Windows"],
    ["Haha, thanks for that! Good night, take care.", "You're welcome! Good night"],
  ]) {
    await send(message, expected);
    await expect(page.locator(".thread article").last().locator("details")).toHaveCount(0);
  }
  expect(await view()).toMatchObject({items:[],orders:[]});
});

for (const width of [390,1440]) test("compound edits exclude checkout and group comparisons stay read-only " + width, async ({page}) => {
  await page.setViewportSize({width,height:900});
  const {send,view} = await startDosaTest(page);
  await send("Hey, dinner for 4 people, 2 are Jain and 2 vegetarian, everything under ₹1200. Show me the plan first.", "For 4 people");
  await expect(page.locator(".reply").last()).toContainText("Jain friendly");
  await page.reload();
  await send("Thanks, but don't add anything. Which dish is the cheapest and what's the ETA?", "Basket ETA");
  const comparison = await page.locator(".reply").last().innerText();
  expect(comparison).toContain("₹272 each");
  expect(comparison).toContain("Basket ETA 33 min");
  expect(new Set(comparison.match(/D\d{4}/g)).size).toBe(4);
  expect(await view()).toMatchObject({cart:{rules:{spend:1199,diets:[]}},items:[],orders:[]});
  await send("Hi Genie, add one D2114 to my cart but don't place the order.", "₹272");
  await page.reload();
  await send("Thanks, make it two and tell me the new total, but don't check out.", "₹544");
  await expect(page.locator(".preview-result")).toHaveCount(0);
  expect(await view()).toMatchObject({items:[{id:"D2114",quantity:2}],total:544,orders:[]});
});

test("qualified suggestions retain allergies and price without adding", async ({page}) => {
  const {send,view} = await startDosaTest(page,"nonveg");
  await send("Hey, I'm vegetarian and allergic to peanuts. Suggest two mild dishes under ₹300, just show me the options.", "Which one");
  const picks = page.locator(".menu-result").last().locator(".pick");
  await expect(picks).toHaveCount(2);
  for (const pick of await picks.all()) await expect(pick).toContainText(/Spice [0-2]\/5/);
  expect(await view()).toMatchObject({cart:{rules:{spend:299,diets:["veg"],allergens:["peanut"]}},items:[],orders:[]});
  await send("Bhai, bahut bhook lagi hai, 250 ke andar kuch spicy veg options dikhao, abhi cart mein mat daalna.", "Inmein");
  for (const pick of await picks.all()) await expect(pick).toContainText(/Spice [45]\/5/);
  await send("Inme se sabse sasta kaunsa hai aur kitni der mein aayega?", "Sabse sasta");
  await expect(page.locator(".reply").last()).toContainText("ETA");
  expect(await view()).toMatchObject({cart:{rules:{spend:250}},items:[],orders:[]});
});

test("group requests require complete quantities and preserve extra restrictions for extraction", () => {
  expect(basketRequest("Masala dosa for 4 people", [], 500)).toMatchObject({group:{food:"masala dosa"}});
  expect(basketRequest("Biryani party for 4 people", [], 500)).toMatchObject({group:{food:"biryani"}});
  expect(basketRequest("Plan dinner for four, two veg and one Jain under ₹1,200", [], 500)).toMatchObject({
    target:"group", group:{people:4, parts:[{diet:"veg",count:2},{diet:"jain",count:1},{diet:"any",count:1}],
      price:{comparison:"lt",value:1200}},
  });
  for (const message of ["Dinner for 4 without peanuts", "Dinner for 4 under 20 minutes", "Dinner for 4 and checkout",
    "Do not plan dinner for 4", "Add 4 dosa", "Dinner for 4 under 500 per person"])
    expect(basketRequest(message, [], 500)).toBeUndefined();
});

for (const width of [390,1440]) test("one quoted group basket with dietary portions " + width, async ({page}) => {
  await page.setViewportSize({width, height:900});
  const {send,view} = await startDosaTest(page, "nonveg", "peanut");
  await send("Plan dinner for 4 people, 2 Jain and 2 veg under ₹1,200", "For 4 people");
  const reply = page.locator(".reply").last();
  await expect(reply).toContainText("Jain friendly");
  await expect(reply).toContainText("Vegetarian");
  const quoted = await reply.innerText();
  expect(await view()).toMatchObject({cart:{rules:{spend:1199,diets:[]}},items:[],orders:[]});
  await page.reload();
  await page.getByRole("button",{name:"Fill cart"}).click();
  await expect(reply).toContainText("fresh preview");
  const cart = await view();
  const items: {quantity:number; price:number; restaurant_id:string; jain_friendly:boolean; veg_type:string; allergens:string[]}[] = cart.items;
  const count = (rows:typeof items) => rows.reduce((n,d) => n+d.quantity,0);
  expect(count(items)).toBe(4);
  expect(count(items.filter(d => d.jain_friendly))).toBeGreaterThanOrEqual(2);
  expect(count(items.filter(d => d.veg_type === "veg"))).toBeGreaterThanOrEqual(2);
  expect(items.every(d => !d.allergens.includes("peanut"))).toBeTruthy();
  expect(new Set(items.map(d => d.restaurant_id)).size).toBe(1);
  expect(cart.total).toBe(items.reduce((n,d) => n+d.price*d.quantity,0));
  expect(cart.total).toBeLessThan(1200);
  expect(quoted.replaceAll(",", "")).toContain("₹"+cart.total);
  expect(cart).toMatchObject({orders:[],pending:null});
  await send("Dinner for 3", "Replace everything");
  await send("no", "No changes");
  expect(await view()).toMatchObject({items,orders:[]});
});

test("add all only fills the directly approved group basket", async ({page}) => {
  const {send,view} = await startDosaTest(page,"nonveg");
  await send("Feed 6 people, 2 are vegetarian, everything under 1500 total", "Vegetarian");
  await send("add all", "fresh preview");
  const {items,cart} = await view();
  const people = (rows: {quantity:number}[]) => rows.reduce((n,d) => n + d.quantity, 0);
  expect(people(items)).toBe(6);
  expect(people(items.filter((d:{veg_type:string}) => d.veg_type === "veg"))).toBeGreaterThanOrEqual(2);
  expect(cart.rules.diets).toEqual([]);
  await send("Masala dosa for 4 people", "Masala Dosa");
  await send("add all", "would replace");
  expect(await view()).toMatchObject({items, cart, orders:[]});
});

test("changed Jain eligibility invalidates an otherwise affordable group quote", async ({page}) => {
  const {send,view} = await startDosaTest(page);
  const message = "Plan lunch for 4 people including 2 Jain under 1500";
  await send(message, "Jain friendly");
  const before = await view();
  const url = new URL(process.env.DATABASE_URL!);
  expect(url.host).toBe("127.0.0.1:55432");
  const sql = postgres(url.href);
  try {
    const [turn] = await sql`SELECT state FROM genie_turns WHERE request=${message} ORDER BY seq DESC LIMIT 1`;
    const {id} = turn.state.proposal.portions.find((p:{diet:string}) => p.diet === "jain");
    try {
      await sql`UPDATE dishes SET jain_friendly=false WHERE id=${id}`;
      await send("yes", "group basket changed");
      expect(await view()).toMatchObject({items:[], cart:before.cart, orders:[]});
    } finally {
      await sql`UPDATE dishes SET jain_friendly=true WHERE id=${id}`;
    }
  } finally {
    await sql.end();
  }
});

test("group plans respect profile diet, counts and persistent total limits", async ({page}) => {
  const {send,view} = await startDosaTest(page);
  await send("Dinner for 3, 2 veg and 2 Jain", "counts exceed");
  await send("Dinner for 3, 1 non-veg", "No single open");
  await send("2 logon ke liye khana", "2 logon ke liye");
  await send("no", "No changes");
  await send("Plan a meal for 10 within ₹400", "cheapest matching");
  await send("Dinner for 10 under 5000", "₹400");
  await expect(page.getByRole("button",{name:"Fill cart"})).toHaveCount(0);
  expect(await view()).toMatchObject({items:[],orders:[],cart:{rules:{spend:400}}});
});

test("only complete repeat and replacement commands bypass interpretation", () => {
  for (const text of ["don't replace my cart with D2114", "reorder under 300", "repeat my order without nuts",
    "clear cart", "replace my cart with D2114 and checkout", "cancel my previous order"])
    expect(basketRequest(text, [])).toBeUndefined();
  expect(basketRequest("cart clear karo aur D2118 add karo", [])).toMatchObject({id:"D2118",language:"Hinglish"});
  expect(basketRequest("clear my cart and add 2 D2114", [])).toMatchObject({id:"D2114",quantity:2});
});

for (const width of [390, 1440]) test("repeat a whole order and replace only the shown basket " + width, async ({page}) => {
  await page.setViewportSize({width, height:900});
  const {send, view} = await startDosaTest(page);
  await send("Repeat my last order", "no previous order");
  const post = (data: object) => page.request.post("/api/account/commerce", {
    headers: {origin:new URL(page.url()).origin}, data,
  });
  const items = [{id:"D2114",quantity:2},{id:"D2118",quantity:1}];
  expect((await post({action:"edit",version:(await view()).cart.version,changes:items})).ok()).toBeTruthy();
  await send("Preview my cart", "₹816");
  await send("yes", "PLACED");
  const placed = await view();
  await send("Repeat my last order", "₹816");
  expect(await view()).toMatchObject({items,cart:{version:placed.cart.version+1},pending:null});
  await send("yes", "fresh preview");
  await send("Preview my cart", "₹816");
  await send("Replace my cart with D2118", "Replace everything");
  await expect(page.getByRole("button",{name:"Yes, place order"})).toHaveCount(0);
  await send("no", "No changes");
  expect(await view()).toMatchObject({items,pending:null,cart:{version:placed.cart.version+1}});
  await send("Clear my cart and add D2118", "Replace everything");
  await page.reload();
  await page.getByRole("button",{name:"Replace cart"}).click();
  await expect(page.locator(".reply").last()).toContainText("fresh preview");
  const replaced = await view();
  expect(replaced).toMatchObject({items:[items[1]],total:272,cart:{version:placed.cart.version+2}});
  await send("wahi order dobara kar do", "replace karna hai");
  expect((await post({action:"edit",version:replaced.cart.version,changes:[{id:"D2118",quantity:2}]})).ok()).toBeTruthy();
  await send("haan", "changed");
  expect((await view()).total).toBe(544);
  await send("Reorder", "Replace everything");
  await send("Show my cart", "₹544");
  await send("yes", "fresh preview");
  expect((await view()).total).toBe(544);
  await send("Reorder", "Replace everything");
  await send("yes", "₹816");
  await send("yes", "fresh preview");
  expect((await view()).orders).toHaveLength(1);
  await send("Preview my cart", "₹816");
  await send("yes", "PLACED");
  expect((await view()).orders).toHaveLength(2);
});

test("repeat prices, consent, account ownership and current restrictions are rechecked", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  await send("Hi, add D2114", "₹272");
  await send("Preview my cart", "₹272");
  await send("yes", "PLACED");
  const before = await view();
  await send("Repeat order " + randomUUID(), "Order not found");
  const url = new URL(process.env.DATABASE_URL!);
  expect(url.host).toBe("127.0.0.1:55432");
  const sql = postgres(url.href);
  try {
    await sql`UPDATE dishes SET price=300 WHERE id='D2114'`;
    await send("Repeat order " + before.orders[0].id, "₹272 → ₹300");
    await send("no", "No changes");
    expect(await view()).toMatchObject({items:[],cart:before.cart});
    await send("Reorder", "Fill your cart");
    await sql`UPDATE dishes SET price=301 WHERE id='D2114'`;
    await send("yes", "Prices changed");
    expect(await view()).toMatchObject({items:[],cart:before.cart});
    await send("Reorder", "₹301");
    await send("yes", "fresh preview");
    await send("Replace my cart with D2118", "Replace everything");
    await send("yes", "₹272");
    const saved = await view();
    await send("Reorder", "Replace everything");
    await sql`UPDATE profiles SET diet='jain' WHERE owner=(SELECT owner FROM orders WHERE id=${before.orders[0].id})`;
    await send("yes", "jain diet");
    await send("Reorder", "jain diet");
    expect(await view()).toMatchObject({items:saved.items,cart:saved.cart,pending:null});
    expect((await view()).orders).toHaveLength(1);
  } finally {
    await sql`UPDATE dishes SET price=272 WHERE id='D2114'`;
    await sql.end();
  }
});

test("recall ranks older names, bounds context and strips private fields", () => {
  const turns = Array.from({length: 60}, (_, i) => ({
    user: "request " + i, genie: "Private address · 30 min\n" + randomUUID(),
    intent: "shopping", dishes: [{name: i === 7 ? "Lemon Rice" : "Idli"}],
  }));
  const history = dialogue(recall(turns, "Show earlier lemon rice options"));
  expect(history.map(t => t.user)).toEqual([0,7,54,55,56,57,58,59].map(i => "request " + i));
  expect(history.every(t => t.genie === "[delivery summary]\n[order]")).toBe(true);
});

async function repeatThanks(send: (message:string, expected:string) => Promise<void>) {
  for (const wording of ["You're welcome!", "Anytime!", "You're welcome!", "My pleasure!", "You're welcome!"])
    await send("thanks!", wording);
}

test("opening search survives five turns and reload but stays within one login", async ({page}) => {
  const {send, view, login} = await startDosaTest(page, "jain");
  await send("Hey Genie, how are you?", "Hi there!");
  await send("Suggest Lemon Rice", "Other options");
  await repeatThanks(send);
  await page.reload();
  await send(revisit, "Other options");
  await expect(page.locator(".menu-result").last().locator("h3").first()).toContainText("Lemon Rice");
  expect(contexts.get(revisit)?.history[0]).toMatchObject({opening:true, recalled:true, user:"Suggest Lemon Rice"});
  expect(await view()).toMatchObject({items:[],orders:[]});

  const response = await page.request.post("/api/account/login", {
    headers: {origin:new URL(page.url()).origin}, data:login,
  });
  expect(response.ok()).toBe(true);
  await page.reload();
  await expect(page.locator(".question")).toHaveCount(0);
  await send("thanks!", "You're welcome!");
  expect(contexts.get("thanks!")?.history).toEqual([]);
});

test("expired preview cannot be confirmed or restored by recalling the opening", async ({page}) => {
  const {send, view, login} = await startDosaTest(page);
  await send("Hi, add D2114", "₹272");
  await send("Preview my cart", "Reply yes");
  const url = new URL(process.env.DATABASE_URL!);
  expect(url.host).toBe("127.0.0.1:55432");
  const sql = postgres(url.href);
  try {
    const expired = await sql`UPDATE previews SET expires = now() - interval '1 minute'
      WHERE owner = (SELECT id FROM users WHERE email = ${login.email})`;
    expect(expired.count).toBe(1);
    await send("yes", "expired");
    await repeatThanks(send);
    expect(contexts.get("thanks!")?.history[0]).toMatchObject({user:"Hi, add D2114", recalled:true});
    await send("yes", "fresh preview");
    await sql`UPDATE genie_turns SET started = now() - interval '31 minutes'
      WHERE owner = (SELECT id FROM users WHERE email = ${login.email})`;
    await page.reload();
    await send("thanks!", "You're welcome!");
    expect(contexts.get("thanks!")?.history).toEqual([]);
    expect(await view()).toMatchObject({total:272, orders:[]});
  } finally {
    await sql.end();
  }
});

test("one matching family is shown first with distinct eligible alternatives", async ({page}) => {
  const {send, view} = await startDosaTest(page, "jain");
  await send("Suggest Lemon Rice", "Other options");
  const names = await page.locator(".menu-result h3").allTextContents();
  expect(names[0]).toContain("Lemon Rice");
  expect(new Set(names.map(name => name.split(" (")[0])).size).toBe(3);
  expect(await view()).toMatchObject({items:[],orders:[]});
});

test("Jain budget changes, a hunger hint and a misspelled rejection stay read-only", async ({page}) => {
  const {send,view} = await startDosaTest(page, "jain", "peanut");
  await send("Budget under 150 rupees", "under ₹150");
  await send(hungry, "Exact match");
  const card = page.locator(".menu-result").last();
  await expect(card).not.toContainText("peanut");
  for (const price of await card.locator("strong").allTextContents()) expect(Number(price.slice(1))).toBeLessThan(150);
  await send("haan find something under 300", "₹300");
  const names = async () => (await card.locator("h3").allTextContents()).map(s => s.split(" (")[0]);
  const first = await names();
  expect(first.length).toBeGreaterThanOrEqual(2);
  await page.reload();
  await send(more, "Inmein se");
  const next = await names();
  expect(next.length).toBeGreaterThanOrEqual(2);
  expect(next.every(name => !first.includes(name))).toBe(true);
  await expect(card).not.toContainText("peanut");
  for (const price of await card.locator("strong").allTextContents()) expect(Number(price.slice(1))).toBeLessThan(300);
  await send("woh wala", "Kaunsi dish");
  expect(await view()).toMatchObject({cart:{rules:{spend:299}},items:[],orders:[]});
  const id = await card.locator("code").nth(1).innerText();
  await send("dusra wala", "Ho gaya");
  expect(await view()).toMatchObject({items:[{id,quantity:1}],orders:[]});
});

test("group size corrections, Hindi hints and explicit quantity", async ({page}) => {
  const {send,view} = await startDosaTest(page);
  await send("I prefer idli","Which dish");
  await send(party,"Kitne log");
  await send("4 log","4 logon ke liye");
  await send("6 log","6 logon ke liye");
  await expect(page.locator(".reply").last()).toContainText("Aap kya pasand karenge?");
  await send("तबीयत ठीक नहीं है","पसंद");
  expect(contexts.get("तबीयत ठीक नहीं है")).toMatchObject({people:6,likes:["idli"]});
  expect(await view()).toMatchObject({items:[],orders:[]});
  await send("dusra wala","Ho gaya");
  await send("do kar do","Ho gaya");
  expect(await view()).toMatchObject({items:[{quantity:2}],orders:[]});
});

test("a craving searches immediately and a named selection adds only the shown dish", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  await send("Budget under 150 rupees", "under ₹150");
  await send(offer, "Inmein se");
  await page.reload();
  await send("bilkul", "Kaunsa option");
  await expect(page.locator(".thread article").last()).not.toContainText("add_to_cart");
  expect(await view()).toMatchObject({items:[],orders:[]});
  await send(snack, "Pav Bhaji");
  const id = await page.locator(".menu-result").last().locator("code").first().innerText();
  await send("ek pav bhaji", "Ho gaya");
  expect(await view()).toMatchObject({items:[{id,quantity:1}],orders:[]});
  await send(offer, "Aur koi option nahi mila");
  await send("Tell me a joke", "two-tired");
  await send("bilkul", "Samajh gaya.");
  await expect(page.locator(".thread article").last().locator("details")).toHaveCount(0);
  expect(await view()).toMatchObject({items:[{id,quantity:1}],orders:[]});
});

test("a heat hint searches safely while ordinary discussion stays tool-free", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  await send("hello", "Hi there!");
  await send(heat, "Inmein se");
  expect([2,3]).toContain(await page.locator(".menu-result .pick").count());
  expect(await view()).toMatchObject({items:[],orders:[]});
  await send(confused, "Kis cheez");
  await send("classifier unavailable", "Which dish");
  await send(craving, "matching drink nahi mili");
  await expect(page.locator(".thread article").last()).toContainText("search_restaurants");
  await expect(page.getByRole("button", {name: "Add to cart"})).toHaveCount(0);
  const before = await view();
  await page.reload();
  await send(acceptSearch, "matching drink nahi mili");
  await expect(page.locator(".menu-result")).toHaveCount(3);
  await expect(page.locator(".thread article").last().locator("details")).toContainText("search_restaurants");
  await send(confused, "Kis cheez");
  await expect(page.locator(".thread article").last().locator("details, .result-card")).toHaveCount(0);
  await expect(page.getByRole("button", {name: "Add to cart"})).toHaveCount(0);
  expect(await view()).toMatchObject({cart:{version:before.cart.version+1, rules:{spend:149}},items:[],orders:[]});
});

test("a vague affirmative cannot choose a variant or approve checkout", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  await send("ek pav bhaji", "Kaunsi dish");
  await expect(page.locator(".menu-result .pick")).toHaveCount(3);
  await page.reload();
  await send("bilkul", "Kaunsa option");
  expect(await view()).toMatchObject({items:[], orders:[]});
  await send("Hi, add D2114", "₹272");
  await send("Preview my cart", "Reply yes");
  await send("bilkul", "Order place nahi hua");
  await send("yes", "fresh preview");
  expect(await view()).toMatchObject({items:[{id:"D2114", quantity:1}],orders:[]});
});

test("rain small talk followed by a strict-budget Hinglish snack suggestion", async ({ page }) => {
  const { send, view } = await startDosaTest(page);
  await send("hello", "Hi there!");
  await send("baaris ho rahi hai", "Samajh gaya.");
  await expect(page.locator(".thread details")).toHaveCount(0);
  await send(rainySnack, "Inmein se");
  expect(contexts.get(rainySnack)?.history.at(-1)?.user).toBe("baaris ho rahi hai");
  const card = page.locator(".menu-result");
  await expect(card).toContainText("under ₹150");
  await expect(card).toContainText(/Spice [45]\/5/);
  expect(Number((await card.locator("strong").first().innerText()).slice(1))).toBeLessThan(150);
  expect(await view()).toMatchObject({ cart: { rules: { spend: 149 } }, items: [], orders: [] });
});

test("warm suggestions remember rejections and never trust an invalid ranking", async ({ page }) => {
  const { send, view } = await startDosaTest(page);
  await send("Budget under 150 rupees", "under ₹150");
  await send("aaj bohot thand hai", "Inmein se");
  await send(warm, "Inmein se");
  const first = rankings.get(warm)!;
  expect(first.length).toBeGreaterThan(1);
  expect(first.every(d => !/Rasmalai|Custard|Salad/.test(d.name))).toBe(true);
  const pick = first.at(-1)!;
  await expect(page.locator(".menu-result").last()).toContainText(pick.id);
  await page.reload();
  const seen = (await page.locator(".menu-result h3").allTextContents()).map(name => name.split(" (")[0]);
  await send(alternate, "₹");
  const next = rankings.get(alternate)!;
  expect(next.every(d => !d.name.startsWith(pick.name.split(" (")[0]))).toBe(true);
  expect(next.every(d => !seen.includes(d.name.split(" (")[0]))).toBe(true);
  await expect(page.locator(".menu-result").last()).toContainText(next[0].id);
  await expect(page.locator(".reply").last()).not.toContainText("confirmed");
  expect(await view()).toMatchObject({cart: {rules: {spend: 149}}, items: [], orders: []});
  await page.locator(".thread article").last().locator(".consent button").first().click();
  await expect(page.locator(".cart-result").last()).toContainText(next[0].name);
  expect(await view()).toMatchObject({ items: [{ id: next[0].id, quantity: 1 }], orders: [] });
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
    const dock = page.locator(".dock");
    await expect(page.getByText("Send message")).toBeEnabled();
    const startY = (await dock.boundingBox())!.y;
    await dock.evaluate(el => {
      const sample = () => {
        if (getComputedStyle(el).transform !== "none") el.setAttribute("data-moved", "true");
        if (!el.hasAttribute("data-moved") && !matchMedia("(prefers-reduced-motion: reduce)").matches)
          requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await send(original, "D2114");
    if (!await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches))
      await expect(dock).toHaveAttribute("data-moved", "true");
    await expect(page.locator(".menu-result")).toBeVisible();
    await expect.poll(async () => (await dock.boundingBox())!.y).toBeGreaterThan(startY + 80);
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
      await page.getByRole("button", {name: "Decline"}).click();
      await expect(page.locator(".reply").last()).toContainText("dismissed");
      await expect(page.getByText("Send message")).toBeEnabled();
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
    const before = await view();
    const edit = await page.request.post("/api/account/commerce", {
      headers: { origin: new URL(page.url()).origin },
      data: { action: "edit", version: before.cart.version, changes:[{id:before.items[0].id,quantity:0}] },
    });
    expect(edit.ok()).toBeTruthy();
    await expect(page.locator(".total")).toContainText("272", {timeout:10000});
    await expect(page.getByRole("button", {name: "Yes, place order"})).toHaveCount(0);
    await send("yes", "fresh preview");
    await expect(page.locator(".cart")).not.toContainText("Order ID");
    await send("Make it two", "₹544");
    await send("Preview my cart", "Over your default");
    await page.reload();
    const request = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/genie"));
    await page.getByRole("button", {name: "Yes, place order"}).click();
    await expect(page.locator(".order-result").last()).toContainText("PLACED");
    await expect(page.getByText("Send message")).toBeEnabled();
    const duplicate = await page.request.post("/api/genie", {
      headers: { origin: "http://127.0.0.1:3174" },
      data: (await request).postDataJSON(),
    });
    expect(duplicate.status()).toBe(409);
    expect((await view()).orders).toHaveLength(1);
    await send("Where is my food?", "Order ");
    if (width === 390) {
      const url = new URL(process.env.DATABASE_URL!);
      expect(url.host).toBe("127.0.0.1:55432");
      const sql = postgres(url.href);
      try {
        const order = (await view()).orders[0].id;
        await sql`UPDATE orders SET placed = now() - interval '65 seconds' WHERE id = ${order}`;
      } finally {
        await sql.end();
      }
      await send("Cancel it", "too late");
    } else await send("Cancel it", "CANCELLED");
    await send("Show me dessert places", "Green Cafe 103");
    await expect(page.locator(".reply").last()).toContainText("Dosa Junction 7");
    await send("Office ke liye 8 Masala Dosa (Large) from Sweet Corner 85", "₹2176");
    expect(await view()).toMatchObject({ items: [], cart: { rules: { spend: 600, minutes: 30 } } });
    if (width === 390) await send("Order 8 Masala Dosa (Large) from Sweet Corner 85", "₹2176 exceeds");
    await send("Raise my spending limit to 2200", "₹2176");
    expect((await view()).items).toMatchObject([{ id: "D2118", quantity: 8 }]);
    if (width === 1440) await send("Preview my cart", "₹2176");
    await send("yes", "second time");
    await expect(page.getByRole("button", {name: "Yes, confirm again"})).toBeVisible();
    await send("No, rehne do", "dismissed");
    await send("provider down", "interrupted");
    await expect(page.locator(".total")).toContainText("2176");
    await expect(page.locator(".cart").getByText(/Order ID /)).toHaveCount(1);
    await expect(page.locator(".review")).toHaveCount(0);
    await send("No soy", "Restrictions applied");
    await send("Show snacks under ₹150 each", "Per item");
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

for (const width of [390, 1440]) {
  test("shared history, tool isolation and consent at " + width, async ({page}) => {
    await page.setViewportSize({width, height:900});
    const {send, view} = await startDosaTest(page);
    await send("Hey Genie, how are you?", "Hi there!");
    await expect(page.locator(".thread details")).toHaveCount(0);
    await send("Hi, add D2114", "₹272");
    expect(contexts.get("Hi, add D2114")?.history.at(-1)?.genie).toBe("Hi there! I'm doing well, thanks!");
    await send("thanks!", "You're welcome!");
    expect(contexts.get("thanks!")?.cart?.total).toBe(272);
    expect(contexts.get("thanks!")?.history.at(-1)?.user).toBe("Hi, add D2114");
    await page.reload();
    await send("Make it two", "₹544");
    expect(contexts.get("Make it two")?.receipt?.total).toBe(272);
    expect(contexts.get("Make it two")?.history.at(-1)?.user).toBe("thanks!");
    await send("Aur batao", "Kaunsi dish chahiye?");
    expect(contexts.get("Aur batao")?.cart?.total).toBe(544);
    await expect(page.locator(".thread article").last().locator("details")).toHaveCount(0);
    await send("maybe later", "Which dish");
    await send("Preview my cart", "Reply yes");
    await expect(page.locator(".preview-result")).toContainText("₹544");
    await page.screenshot({path: test.info().outputPath("preview.png"), animations: "disabled"});
    await expect(page.getByRole("button", {name: "Yes, place order"})).toBeInViewport();
    await send("Tell me a joke", "two-tired");
    await send("yes", "fresh preview");
    await send("bye", "interrupted");
    expect(await view()).toMatchObject({total:544, orders:[]});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("relative edits use the saved cart version and never revive checkout", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  await send("Hi, add D2114", "₹272");
  await page.reload();
  await send("one more", "₹544");
  await send("Preview my cart", "Over your default");
  await send("ek aur", "₹816");
  await send("yes", "fresh preview");
  await send("two fewer", "₹272");
  await send("two fewer", "What quantity");
  const before = await view();
  expect(before.items).toMatchObject([{id:"D2114",quantity:1}]);
  const edit = await page.request.post("/api/account/commerce", {
    headers: {origin:new URL(page.url()).origin},
    data: {action:"edit",version:before.cart.version,changes:[{id:"D2114",quantity:2}]},
  });
  expect(edit.ok()).toBeTruthy();
  await page.reload();
  await send("one more", "cart changed");
  expect(await view()).toMatchObject({items:[{id:"D2114",quantity:2}],orders:[]});
  await send("two fewer", "Updated cart");
  expect(await view()).toMatchObject({items:[],orders:[]});
});

test("dish answers distinguish variants and ties without capturing mixed requests", () => {
  const first = {id:"D0001", name:"Rice", restaurant:"A", price:90, eta:20.3, spice_level:1, rating:4, veg_type:"veg", allergens:[]};
  const rows = [first, {...first,id:"D0002",restaurant:"B",eta:20.9,spice_level:3,rating:4.5}];
  expect(dishAnswer("Which arrives faster?", rows)?.text.split("\n")[0]).toContain("Rice (D0001) and Rice (D0002)");
  expect(dishAnswer("Which is highest rated?", rows)?.text.split("\n")[0]).toMatch(/— Rice \(D0002\)$/);
  expect(dishAnswer("Kaunsa kam teekha hai?", rows)?.text.split("\n")[0]).toMatch(/— Rice \(D0001\)$/);
  expect(dishAnswer("Explain Rice", rows)?.text).toContain("Which dish");
  expect(dishAnswer("Why D0002?", rows)?.text).toContain("Highest rating");
  for (const message of ["compare them and add one", "which is cheaper under 100", "why this, I'm allergic to peanuts", "something cheaper"])
    expect(dishAnswer(message,rows)).toBeUndefined();
});

test("displayed facts survive reload and small talk without edits or consent", async ({page}) => {
  const {send,view} = await startDosaTest(page);
  await send("Hi, add D2114", "₹272");
  await send("Show me two cheaper options", "Which one");
  const before = await view();
  const picks = page.locator(".menu-result").last().locator(".pick");
  const facts = await picks.evaluateAll(nodes => nodes.map(node => ({
    name: node.querySelector("h3")!.textContent!,
    id: node.querySelector("code")!.textContent!,
    venue: node.querySelector("small")!.textContent!.replace(/^\d+\. /,""),
    rating: node.querySelectorAll("small")[1].textContent!,
    price: node.querySelector("strong")!.textContent!,
    eta: node.textContent!.match(/\d+ min/)![0],
    spice: node.textContent!.match(/Spice \d\/5/)![0],
  })));
  expect(facts).toHaveLength(2);
  await page.reload();
  await send("Why this?", "Which dish");
  await page.reload();
  await send("2", facts[1].id);
  expect((await view()).cart.version).toBe(before.cart.version);
  await send("Explain the second one", facts[1].id);
  const reply = page.locator(".reply").last();
  for (const value of Object.values(facts[1])) await expect(reply).toContainText(value);
  await send("Compare first and second", "Among the options shown");
  for (const row of facts) for (const value of Object.values(row)) await expect(reply).toContainText(value);
  await send("Kaunsa sasta hai?", "Sabse sasta");
  const cheapest = Math.min(...facts.map(d => Number(d.price.slice(1))));
  const heading = (await reply.innerText()).split("\n")[0];
  for (const row of facts) expect(heading.includes(row.id)).toBe(Number(row.price.slice(1)) === cheapest);
  await send("hello", "Hi there!");
  await page.reload();
  await send("hello", "Hello!");
  await send("Preview my cart", "Reply yes");
  await send("Which one is spicier?", "Spiciest");
  await send("yes", "fresh preview");
  expect(await view()).toMatchObject({cart:{version:before.cart.version},total:272,orders:[]});
});

for (const comparison of ["cheaper", "milder"]) {
  test(comparison + " results respect the requested count and ask before ambiguous edits", async ({page}) => {
    const {send, view} = await startDosaTest(page);
    await send("Hi, add D2114", "₹272");
    await page.reload();
    await send("Show me two " + comparison + " options", "Which one");
    const picks = page.locator(".menu-result").last().locator(".pick");
    await expect(picks).toHaveCount(2);
    const verifyComparison = async () => {
      for (const row of await picks.allInnerTexts()) {
        if (comparison === "cheaper") expect(Number(row.match(/₹(\d+)/)?.[1])).toBeLessThan(272);
        else expect(Number(row.match(/Spice (\d+)/)?.[1])).toBeLessThan(4);
      }
    };
    await verifyComparison();
    await page.reload();
    await send("one more", "Which dish");
    await send("something cheaper", "Which dish");
    await send("Show me five more options", "Which one");
    await expect(picks).toHaveCount(5);
    await verifyComparison();
    expect(await view()).toMatchObject({items:[{id:"D2114",quantity:1}],orders:[]});
  });
}

test("Hinglish alternatives, saved IDs and explicit preview consent", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  await send("Bhai bahut bhuk lagi hai", "Inmein se");
  const ids = () => page.locator(".menu-result").last().locator("code").allInnerTexts();
  const first = await ids();
  expect([2,3]).toContain(first.length);
  await send("kuch aur", "Inmein se");
  const next = await ids();
  expect([2,3]).toContain(next.length);
  expect(next.some(id => first.includes(id))).toBe(false);
  expect(await view()).toMatchObject({items:[], orders:[]});
  await page.reload();
  await send("dusra wala", "Ho gaya");
  expect(await view()).toMatchObject({items:[{id:next[1],quantity:1}]});
  await send("do kar do", "Ho gaya");
  await send("order kar do", "Haan ya nahi");
  expect(await view()).toMatchObject({items:[{id:next[1],quantity:2}],orders:[]});
  await send("haan", "PLACED");
  expect(await view()).toMatchObject({items:[]});
  expect((await view()).orders).toHaveLength(1);
});

test("cart reads and preview work offline but qualified requests still need review", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  await send("Hi, add D2114", "₹272");
  offlineRequests = [];
  try {
    await send("Cart dikhao", "₹272");
    await send("What's my total?", "₹272");
    await send("Proceed to checkout", "Reply yes");
    expect((await view()).pending.summary.total).toBe(272);
    await send("Show my basket", "₹272");
    await send("yes", "fresh preview");
    await send("order kar do", "Haan ya nahi");
    await send("no", "dismissed");
    expect(offlineRequests).toEqual([]);
    await send("Checkout under 200", "Rate limit");
    expect(offlineRequests).toContain("Checkout under 200");
    expect(await view()).toMatchObject({items:[{id:"D2114",quantity:1}],orders:[]});
    expect((await view()).pending).toBeFalsy();
  } finally {
    offlineRequests = undefined;
  }
});

for (const scenario of [
  {role:"router", status:429, after:"1"},
  {role:"plan_action_v1", status:503},
  {role:"extract_restrictions_v1", status:504},
]) {
  test(`recover ${scenario.role} once and write the cart once`, async ({page}) => {
    const {send, view} = await startDosaTest(page);
    await expect(page.getByRole("button", {name:"Send message"})).toBeEnabled();
    const before = await view();
    fault = {...scenario, calls:[]};
    try {
      await send("Hi, add D2114", "₹272");
      expect(fault.calls.sort()).toEqual(["router","extract_restrictions_v1","plan_action_v1",scenario.role].sort());
      expect(await view()).toMatchObject({
        cart:{version:before.cart.version+1}, items:[{id:"D2114",quantity:1}], orders:[],
      });
    } finally {
      fault = undefined;
    }
  });
}

test("long throttles and malformed interpretation stop before any edit", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  await expect(page.getByRole("button", {name:"Send message"})).toBeEnabled();
  const before = await view();
  try {
    fault = {role:"router", status:429, after:"60", calls:[]};
    await send("Hi, add D2114", "Rate limit");
    expect(fault.calls).toEqual(["router"]);
    fault = {role:"extract_restrictions_v1", status:200, calls:[]};
    await send("Hi, add D2114", "interrupted");
    expect(fault.calls.sort()).toEqual(["extract_restrictions_v1","plan_action_v1","router"]);
    expect(await view()).toMatchObject({cart:{version:before.cart.version},items:[],orders:[]});
  } finally {
    fault = undefined;
  }
});

test("an exhausted allowance blocks the planner retry", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  const url = new URL(process.env.DATABASE_URL!);
  expect(url.host).toBe("127.0.0.1:55432");
  const sql = postgres(url.href);
  const [prior] = await sql`SELECT micros FROM genie_spend`;
  try {
    // Simulate a concurrent turn consuming the remaining fixture allowance.
    fault = {role:"plan_action_v1", status:503, calls:[], exhaust: async () => {
      await sql`UPDATE genie_spend SET micros=10000000`;
    }};
    await send("Hi, add D2114", "allowance reached");
    expect(fault.calls.sort()).toEqual(["extract_restrictions_v1","plan_action_v1","router"]);
    expect(await view()).toMatchObject({items:[],orders:[]});
  } finally {
    fault = undefined;
    await sql`UPDATE genie_spend SET micros=${prior.micros}`;
    await sql.end();
  }
});

test("model throttling and timeouts preserve cart contents", async ({page}) => {
  const {send, view} = await startDosaTest(page);
  await send("Hi, add D2114", "₹272");
  const before = await view();
  await send("router busy", "Rate limit");
  await send("Add D2114 please", "timed out");
  expect(await view()).toMatchObject({cart:{version:before.cart.version},items:before.items,orders:[]});
});

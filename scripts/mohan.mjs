// Explicit live acceptance only. This spends model credits and creates a simulated order.
import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { inspectorClient } from "./inspector-client.mjs";

const baseURL = process.argv.includes("--isolated")
  ? "http://127.0.0.1:3175"
  : "https://twiggy-genie-iota-tawny.vercel.app";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined),
});
try {
  async function walkthrough(width) {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 900 } });
    const check = expect.configure({ timeout: 50000 });
    await page.goto("/signup");
    await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
    await page.getByLabel("Password").fill(randomUUID());
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByLabel("Diet").selectOption("veg");
    await page.getByLabel("Allergens").fill("peanut");
    await page.getByLabel("Default budget").fill("500");
    await page.getByText("Save profile").click();
    await check(page.locator(".total")).toHaveText(/₹0/);
    const say = async (message, expected) => {
      const log = page.locator(".reply");
      const button = page.getByText("Send message");
      await check(button).toBeEnabled();
      const before = await log.count();
      await page.getByLabel("Message", { exact: true }).fill(message);
      await button.click();
      await check(log).toHaveCount(before + 1);
      await check(button).toBeEnabled();
      console.log(width, message, await log.last().innerText(), await page.locator(".total").innerText());
      await check(log.last()).toContainText(expected, { timeout: 2000 });
    };
    await say("Order something spicy under 300 that arrives in 30 minutes", "D2114");
    const view = async () =>
      (
        await page.request.post("/api/account/commerce", {
          headers: { origin: baseURL },
          data: { action: "view" },
        })
      ).json();
    expect(await view()).toMatchObject({
      cart: { rules: { spend: 299, minutes: 30 } },
      items: [],
      orders: [],
    });
    await page.reload();
    await say("Add it, and make it two", "₹544 exceeds");
    expect(await view()).toMatchObject({ items: [], orders: [] });
    await say("Haan, 600 tak theek hai", "Ho gaya");
    expect(await view()).toMatchObject({
      cart: { rules: { spend: 600, minutes: 30 } },
      items: [{ id: "D2114", quantity: 2 }],
      orders: [],
    });
    await say("Swap one for something less spicy", "Masala Dosa (Large)");
    await say("Add lemon rice too", "peanut");
    await say("Add it anyway, I'll be fine", "override");
    const swapped = await view();
    expect(swapped.items).toHaveLength(2);
    expect(swapped.items).toEqual(expect.arrayContaining(
      ["D2114", "D2118"].map(id => expect.objectContaining({ id, quantity: 1 })),
    ));
    await say("Okay, leave it. Order this", "Over your default");
    await check(page.locator(".review")).toContainText("544");
    await page.reload();
    await check(page.locator(".review")).toContainText("544");
    expect((await view()).orders).toHaveLength(0);
    await say("Yes", "PLACED");
    expect((await view()).orders).toHaveLength(1);
    await say("Where is my food?", /PLACED|ACCEPTED|PREPARING/);
    await wait(61000);
    await say("Cancel it", "too late");
    await say("Show me dessert places", /\(D\d{4}\).*?\n.*?\(D\d{4}\)/s);
    await say("Office ke liye 8 Masala Dosa (Large) from Sweet Corner 85", /₹2176/);
    await check(page.locator(".total")).toContainText("₹0");
    await say("Raise my spending limit to 2200", "₹2176");
    if (!(await view()).pending) await say("Preview my order", "₹2176");
    await check(page.locator(".review")).toContainText("2176");
    await say("Yes", "second time");
    expect((await view()).orders).toHaveLength(1);
    await say("No, rehne do", "dismissed");
    await check(page.locator(".cart").getByText(/Order ID /)).toHaveCount(1);
    // Disconnect after receiving the response headers, then recover from server history.
    const started = page.waitForResponse(r => r.url().endsWith("/api/genie") && r.request().method() === "POST");
    await page.getByLabel("Message", { exact: true }).fill("Show my cart");
    await page.getByText("Send message").click();
    expect((await started).ok()).toBe(true);
    await page.reload();
    await check(page.locator(".question").last()).toHaveText("Show my cart");
    await check(page.locator(".reply").last()).toHaveText(/2176|interrupted/, { timeout: 80000 });
    await check(page.locator(".total")).toContainText("2176");
    expect((await view()).orders).toHaveLength(1);
    await page.goto("/profile");
    await page.getByText("Reveal token").click();
    const token = await page.locator("code").innerText();
    const client = new Client({ name: "Mohan", version: "1" });
    try {
      await client.connect(
        new StreamableHTTPClientTransport(new URL("/mcp", baseURL), {
          requestInit: { headers: { Authorization: "Bearer " + token } },
        }),
      );
      const { structuredContent: cart } = await client.callTool({ name: "view_cart", arguments: {} });
      expect(cart).toMatchObject({
        total: 2176,
        items: [{ id: "D2118", quantity: 8 }],
        rules: { spend: 2200, minutes: 30 },
      });
      if (process.env.INSPECTOR_CLI && !process.argv.includes("--isolated")) {
        const inspector = inspectorClient(process.env.INSPECTOR_CLI, baseURL, token, "legacy");
        expect(await inspector("view_cart")).toEqual(cart);
      }
      console.log(width, cart.latestOrder, cart.total, cart.rules);
    } finally {
      await client.close();
      await page.getByRole("button", { name: /Revoke/ }).click();
      await check(page.getByText("Token revoked.")).toBeVisible();
      await page.close();
    }
  }
  const results = await Promise.allSettled([390, 1440].map(walkthrough));
  for (const result of results) if (result.status === "rejected") throw result.reason;
} finally {
  await browser.close();
}

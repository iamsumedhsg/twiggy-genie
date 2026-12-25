// Run explicitly against Production with a locally installed Inspector 2.13 CLI entry.
import { chromium, expect } from "@playwright/test";
import { inspectorClient } from "./inspector-client.mjs";
import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";

const baseURL = "https://twiggy-genie-iota-tawny.vercel.app";
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
const page = await browser.newPage({ baseURL });
const profile = { city: "Bengaluru", diet: "veg", allergens: ["peanut"], budget: 500 };
async function journey(personal) {
  const era = personal ? "legacy" : "modern";
  const log = (...args) => console.log(personal ? "personal 2025-11-25" : "eval 2026-07-28", ...args);
  let token;
  if (personal) {
    await page.goto("/signup");
    await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
    await page.getByLabel("Password").fill(randomUUID());
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByLabel("Diet").selectOption("veg");
    await page.getByLabel("Default budget").fill("500");
    await page.getByLabel("Allergens").fill("peanut");
    await page.getByText("Save profile").click();
    await page.waitForURL("**/genie");
    await page.goto("/profile");
    await page.getByText("Reveal token").click();
    token = await page.locator("code").innerText();
    await page.goto("/genie");
  } else token = (await (await page.request.post("/api/eval/token", { data: profile })).json()).token;
  assert.ok(token);
  const inspector = inspectorClient(process.argv[2], baseURL, token, era, log);
  await inspector();
  await inspector("search_restaurants", { text: "D2114" });
  await inspector("get_menu", { restaurant: "R085" });
  for (const late of [false, true]) {
    await inspector("add_to_cart", { id: "D2114", quantity: 2, operation: "set" });
    assert.equal((await inspector("view_cart")).total, 544);
    if (personal) {
      await expect(page.getByLabel("Quantity")).toHaveValue("2", { timeout: 15000 });
      await expect(page.locator(".total")).toContainText("544");
    }
    const { confirmation } = await inspector("preview_order");
    if (personal) {
      await page.reload();
      await expect(page.locator(".review")).toContainText("544");
    }
    const {
      order: { id: order },
    } = await inspector("place_order", { confirmation, accept: true, warnings: true });
    if (late) await pause(61000);
    const tracked = await inspector("track_order", { order });
    if (late) assert.equal(tracked.order.status, "PREPARING");
    const result = await inspector("cancel_order", { order });
    if (late) assert.equal(result.reason, "late");
    else assert.equal(result.order.status, "CANCELLED");
    if (personal) {
      await page.reload();
      await expect(page.getByText("Order ID " + order)).toBeVisible();
      await expect(page.getByText(late ? "PREPARING" : "CANCELLED")).toBeVisible();
      await expect(page.getByLabel("Quantity")).toHaveCount(0);
    }
  }
  if (personal) {
    await page.goto("/profile");
    await page.getByText("Revoke token").click();
    await expect(page.getByText("Token revoked.")).toBeVisible();
    const revoked = await page.request.post("/mcp", { headers: { Authorization: "Bearer " + token } });
    assert.equal(revoked.status(), 401);
    await assert.rejects(inspector(), /401|auth_required/);
    log("revoked HTTP 401 and Inspector rejected discovery");
  }
}
try {
  await Promise.all([journey(false), journey(true)]);
} finally {
  await browser.close();
}

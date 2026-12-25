// Run explicitly against Production with a locally installed Inspector 2.13 CLI entry.
import { chromium, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";

const baseURL = "https://twiggy-genie-iota-tawny.vercel.app";
const entry = pathToFileURL(process.argv[2]).href;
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
  async function inspector(name, args = {}) {
    // Send the bearer over stdin. Keep it out of command lines, traces and transcripts.
    const code = `let data=""; for await(const chunk of process.stdin)data+=chunk;
      process.argv=["node",process.env.CLI,...JSON.parse(data)];
      const {runCli,handleError}=await import(process.env.CLI);
      await runCli(process.argv).then(()=>process.exit(0)).catch(handleError);`;
    const child = spawn(process.execPath, ["--input-type=module", "-e", code], {
      env: { ...process.env, CLI: entry },
      timeout: 60000,
    });
    let out = "",
      err = "";
    child.stdout.on("data", (s) => (out += s));
    child.stderr.on("data", (s) => (err += s));
    child.stdin.end(
      JSON.stringify([
        baseURL + "/mcp",
        "--protocol-era",
        era,
        "--header",
        "Authorization: Bearer " + token,
        "--method",
        name ? "tools/call" : "tools/list",
        ...(name ? ["--tool-name", name, "--tool-args-json", JSON.stringify(args)] : []),
      ]),
    );
    const exit = await new Promise((resolve) => child.once("close", (code, signal) => resolve(signal ?? code)));
    let result;
    try {
      result = JSON.parse(out);
    } catch {
      if (/401|Unauthorized/.test(err + out)) throw Error("401");
      throw Error(
        "Inspector " +
          (name ?? "list") +
          " failed (" + exit + "). " +
          (err + out).replaceAll(token, "[redacted]").slice(0, 250),
      );
    }
    if (!name) {
      const names = (result.tools ?? result).map((t) => t.name);
      assert.equal(names.length, 8);
      log("tools/list", names.join(","));
      return;
    }
    const r = result.structuredContent ?? JSON.parse(result.content[0].text);
    log(
      name,
      r.order?.id ?? r.confirmation ?? args.order ?? args.id ?? "",
      r.reason ?? r.order?.status ?? r.total ?? "ok",
    );
    return r;
  }
  await inspector();
  await inspector("search_restaurants", { text: "D2114" });
  await inspector("get_menu", { restaurant: "R085" });
  for (const late of [false, true]) {
    await inspector("add_to_cart", { id: "D2114", quantity: 2, operation: "set" });
    assert.equal((await inspector("view_cart")).total, 544);
    if (personal) {
      await page.reload();
      await expect(page.getByLabel("Quantity")).toHaveValue("2");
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

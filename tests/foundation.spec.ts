import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { bearerOwner } from "../lib/bearer";

const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
test.afterAll(async () => { await sql.end(); });

async function account(page: Page, email: string, signup = true) {
  await page.goto(signup ? "/signup" : "/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: signup ? "Create account" : "Log in" }).click();
  await expect(page).toHaveURL(signup ? /profile$/ : /genie$/);
}

const password = randomUUID();
for (const width of [390, 1440]) {
  test(`accounts and keyboard navigation at ${width}px`, async ({ page, browser }) => {
    const email = randomUUID() + "@example.org";
    await page.setViewportSize({ width, height: 900 });
    const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.goto("/profile");
    await expect(page).toHaveURL(/login$/);
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(23, 18, 15)");
    await expect(page.locator("body")).toHaveCSS("color", "rgb(236, 224, 219)");
    await page.keyboard.press("Tab");
    await expect(page.getByText("Skip to content")).toBeFocused();
    await fits();
    await account(page, email);
    await page.getByLabel("Diet").selectOption("veg");
    await page.getByLabel("Default budget").fill("0");
    await page.getByText("Save profile").click();
    await expect(page.locator(":invalid").first()).toBeVisible();
    await page.getByLabel("Default budget").fill("500");
    await page.getByText("Save profile").click();
    await expect(page.getByText("Send message")).toBeEnabled();
    await page.getByRole("link", { name: "Discover" }).click();
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(23, 18, 15)");
    await page.locator(".cart-float").click();
    await expect(page.getByText("Your cart is empty.")).toBeVisible();
    await expect(page.getByText("Preview order")).toBeDisabled();
    await fits();
    await page.keyboard.press("Escape");
    await expect(page.locator(".cart-float")).toBeFocused();
    await page.getByRole("link", { name: "Profile" }).click();
    await page.getByRole("button", { name: "Edit profile" }).click();
    await page.getByLabel("Delivery address").fill("Park Road");
    await page.getByLabel("Latitude").fill("12.99");
    await page.getByLabel("Longitude").fill("77.59");
    await page.getByRole("checkbox").check();
    await page.getByLabel("Delivery address").fill("Lake Road");
    await expect(page.getByRole("checkbox")).not.toBeChecked();
    await page.getByRole("checkbox").check();
    await page.getByLabel("Allergens").fill("nuts, milk, prawns, sesame");
    await expect(page.getByText(/Tracked allergens/)).toContainText("peanut, tree_nut, dairy, shellfish");
    await page.getByText("Save profile").click();
    await expect(page).toHaveURL(/genie$/);
    await page.goto("/profile");
    await page.getByText("Reveal token").click();
    const token = await page.locator("code").innerText({ timeout: 15000 });
    const owner = await bearerOwner(sql, token);
    expect(owner).toBeTruthy();
    await fits();
    await page.getByText("Log out").click();
    await expect(page).toHaveURL(/login$/);
    const fresh = await browser.newPage({ viewport: {width, height: 900} });
    await account(fresh, email, false);
    await fresh.goto("/profile");
    await fresh.reload();
    await expect(fresh.locator(".profile-summary")).toContainText("Lake Road");
    await expect(fresh.getByText(/cannot check for sesame/)).toBeVisible();
    await fresh.getByRole("button", { name: "Edit profile" }).click();
    await expect(fresh.getByLabel("Delivery address")).toHaveValue("Lake Road");
    await expect(fresh.getByText(/cannot check for sesame/)).toBeVisible();
    await fresh.getByText("Reveal token").click();
    expect((await fresh.locator("code").innerText()) === token).toBe(true);
    await account(page, randomUUID() + "@example.org");
    await expect(page.getByLabel("Delivery address")).toHaveValue("");
    const url = new URL(page.url());
    const endpoint = "/api/account/profile";
    expect((await page.request.post(endpoint, { headers: { origin: "https://invalid.example" } })).status()).toBe(403);
    const data = { owner, city: "Delhi", diet: "veg", allergens: [], budget: 12, location: null };
    expect((await page.request.post(endpoint, { headers: { origin: url.origin }, data })).status()).toBe(400);
    await fresh.getByText("Revoke token").click();
    await expect(fresh.getByText("Token revoked.")).toBeVisible();
    expect(await bearerOwner(sql, token)).toBeUndefined();
    await sql`UPDATE sessions SET expires = now() WHERE owner = ${owner!}`;
    await fresh.getByText("Reveal token").click();
    await expect(fresh).toHaveURL(/login$/);
    await fresh.close();
  });
}

test("eval credentials are distinct and isolated", async ({request}) => {
  const endpoint = "/api/eval/token";
  const owners = new Set();
  for (const diet of ["veg", "veg", "jain", "eggetarian", "nonveg"]) {
    const data = { diet, city: "Delhi", allergens: ["nuts"], budget: 500 };
    const response = await request.post(endpoint, {data});
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const result = await response.json();
    expect(Object.keys(result)).toEqual(["token"]);
    const owner = await bearerOwner(sql, result.token);
    expect(owner).toBeTruthy();
    owners.add(owner);
    const [row] = await sql`SELECT diet, allergens, lat FROM profiles WHERE owner = ${owner!}`;
    expect(row).toEqual({diet, allergens: ["peanut", "tree_nut"], lat: 28.6139});
  }
  const warned = await request.post(endpoint, {
    data: { diet: "veg", city: "Pune", allergens: ["milk", "sesame"], budget: 300 },
  });
  expect(warned.status()).toBe(200);
  expect(warned.headers()["x-twiggy-warning"]).toContain("cannot check");
  const body = await warned.json();
  expect(Object.keys(body)).toEqual(["token"]);
  const id = await bearerOwner(sql, body.token);
  const [saved] = await sql`SELECT allergens, unsupported FROM profiles WHERE owner = ${id!}`;
  expect(saved).toEqual({ allergens: ["dairy"], unsupported: ["sesame"] });
  expect(owners.size).toBe(5);
  expect((await request.post(endpoint, { data: {} })).status()).toBe(400);
});

import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("production saves an edit across separate browser sessions", async ({ page, browser }) => {
  test.skip(process.env.TWIGGY_LIVE_SMOKE !== "1");
  const email = "smoke-" + randomUUID() + "@example.org";
  const password = randomUUID();
  await page.goto("/signup");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", {name: "Create account"}).click();
  await page.getByLabel("Diet").selectOption("veg");
  await page.getByLabel("Default budget").fill("500");
  await page.getByText("Save profile").click();
  await expect(page).toHaveURL(/genie$/);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Default budget").fill("575");
  await page.getByLabel("Allergens").fill("nuts, sesame");
  await page.getByText("Save profile").click();
  await expect(page).toHaveURL(/genie$/);
  await page.getByRole("link", { name: "Profile" }).click();
  await page.getByText("Log out").click();
  await expect(page).toHaveURL(/login$/);

  const fresh = await browser.newPage();
  try {
    await fresh.goto("/login");
    await fresh.getByLabel("Email address").fill(email);
    await fresh.getByLabel("Password").fill(password);
    await fresh.getByRole("button", {name: "Log in"}).click();
    await expect(fresh).toHaveURL(/genie$/);
    await fresh.goto("/profile");
    await fresh.getByRole("button", { name: "Edit profile" }).click();
    await expect(fresh.getByLabel("Default budget")).toHaveValue("575");
    await expect(fresh.getByLabel("Allergens")).toHaveValue("peanut, tree_nut, sesame");
    await expect(fresh.getByText(/cannot check for sesame/)).toBeVisible();
    await fresh.getByText("Log out").click();
    await expect(fresh).toHaveURL(/login$/);
  } finally {
    await fresh.close();
  }
});

import { purchase } from "./purchase";

test("manual commerce on Production",async ({page})=>{
  test.skip(process.env.TWIGGY_LIVE_SMOKE!=="1");
  test.setTimeout(240000);
  await purchase(page);
});

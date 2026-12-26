import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

export async function purchase(page: Page) {
  await page.goto("/signup");
  await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
  await page.getByLabel("Password").fill(randomUUID());
  await page.getByText("Create account", { exact: true }).last().click();
  await page.getByLabel("Diet").selectOption("veg");
  await page.getByLabel("Default budget").fill("500");
  await page.getByLabel("Allergens").fill("peanut");
  await page.getByText("Save profile").click();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const find = async (id: string) => {
    await page.getByLabel("Dish name or ID").fill(id);
    await button("Search menu").click();
    await button("Add " + id).click();
  };
  const change = async (n: number) => {
    await page.getByLabel("Quantity").fill(String(n));
    await button("Update").click();
    await expect(page.locator(".total")).toContainText("₹" + 272 * n);
  };
  const preview = async () => {
    await button("Preview order").click();
    await expect(page.locator(".review")).toContainText("Over your default budget");
  };
  const accept = async (name = "Place order") => {
    await page.getByLabel("I accept the warnings").check();
    await button(name).click();
  };
  await find("D2103");
  await expect(page.locator(".feedback")).toContainText("contains peanut");
  await find("D2114");
  await button("Add D2114").click();
  await expect(page.locator(".total")).toContainText("₹544");
  await page.reload();
  await expect(page.getByLabel("Quantity")).toHaveValue("2");
  await change(3);
  await preview();
  await button("Decline").click();
  await expect(page.locator(".review")).toHaveCount(0);
  await expect(page.getByLabel("Quantity")).toHaveValue("3");
  await preview();
  const other = await page.context().newPage();
  await other.goto("/genie");
  await other.getByLabel("Quantity").fill("2");
  await other.getByText("Update", { exact: true }).click();
  await expect(other.locator(".total")).toContainText("₹544");
  await other.close();
  await expect(page.locator(".review")).toHaveCount(0,{timeout:15000});
  await expect(page.locator(".total")).toContainText("544");
  await preview();
  await accept();
  await expect(page.getByText("Your cart is empty.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Order ID /)).toHaveCount(1);
  await button("Track").click();
  await button("Cancel order").click();
  await expect(page.getByText("CANCELLED", { exact: true })).toBeVisible();
  await find("D2118");
  await change(8);
  await preview();
  await accept();
  await expect(button("Confirm again")).toBeVisible();
  await expect(page.getByText(/Order ID /)).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  await accept("Confirm again");
  await expect(page.getByText(/Order ID /)).toHaveCount(2);
  await expect(page.getByText("Your cart is empty.")).toBeVisible();
}

export async function refusedQuantity(page: Page) {
  const quantity = page.getByLabel("Quantity");
  const feedback = page.locator(".feedback");
  await quantity.fill("2");
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(feedback).toContainText("exceeds your ₹299 limit");
  await expect(quantity).toHaveValue("1");
  await expect(page.locator(".cart .dish")).toContainText("₹286 × 1");
  await expect(page.locator(".total")).toContainText("₹286");
  await quantity.fill("3");
  const poll = page.waitForResponse(r => r.url().endsWith("/commerce") && r.request().postDataJSON().action === "view");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await poll;
  await expect(quantity).toHaveValue("3");
  await expect(feedback).toContainText("exceeds your ₹299 limit");
}

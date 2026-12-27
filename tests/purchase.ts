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
  await expect(page).toHaveURL(/genie$/);
  await page.getByRole("link", { name: "Discover" }).click();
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
  await expect(page.locator(".delivery-float")).toHaveCount(0);
  await find("D2103");
  await expect(page.locator(".feedback")).toContainText("contains peanut");
  await find("D2114");
  await button("Add D2114").click();
  await expect(page.locator(".cart-float")).toContainText("₹544");
  await page.locator(".cart-float").click();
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
  await other.goto("/discover#cart");
  await other.getByLabel("Quantity").fill("2");
  await other.getByText("Update", { exact: true }).click();
  await expect(other.locator(".total")).toContainText("₹544");
  await other.close();
  await accept();
  await expect(page.locator(".feedback")).toContainText("Cart changed");
  await button("Refresh").click();
  await expect(page.locator(".review")).toHaveCount(0);
  await preview();
  await accept();
  await expect(page.getByText("Your cart is empty.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Order ID /)).toHaveCount(1);
  await expect(page.locator(".delivery-float")).toBeVisible();
  await button("Track").click();
  await expect(page.getByLabel("Delivery progress")).toBeVisible();
  await expect(page.locator(".destination")).toContainText("Bengaluru city centre");
  await button("Cancel order").click();
  await button("Keep order").click();
  await button("Cancel order").click();
  await button("Confirm cancellation").click();
  await expect(page.getByText("CANCELLED", { exact: true })).toBeVisible();
  await expect(page.locator(".delivery-float")).toHaveCount(0);
  await button("Close cart").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await find("D2118");
  await page.locator(".cart-float").click();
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
  await button("Close cart").click();
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.locator(".delivery-float")).toBeVisible();
  await expect(page.locator(".orders article")).toHaveCount(2);
  await expect(page.locator(".orders")).toContainText("CANCELLED");
  await page.getByRole("link", { name: "Track or cancel orders" }).click();
  await expect(page.locator("#orders")).toBeInViewport();
  await button("Close cart").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

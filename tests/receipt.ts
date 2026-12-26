import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

export const compound = "place a order for dal makhni under 300 and make it deliver to whitefield";

export async function receiptJourney(page: Page, width: number) {
  const check = expect.configure({ timeout: 45000 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const receipt = page.getByLabel("Draft receipt");
  const login = { email: randomUUID() + "@example.org", password: randomUUID() };
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/signup");
  await page.getByLabel("Email address").fill(login.email);
  await page.getByLabel("Password").fill(login.password);
  await button("Create account").click();
  await page.getByLabel("Diet").selectOption("veg");
  await page.getByLabel("Default budget").fill("500");
  await button("Save profile").click();
  const send = async (message: string, expected: string | RegExp) => {
    await check(button("Send message")).toBeEnabled();
    await page.getByLabel("Message", { exact: true }).fill(message);
    await button("Send message").click();
    await check(page.locator(".question").last()).toHaveText(message);
    await check(button("Send message")).toBeEnabled();
    await check(page.locator(".reply").last()).toContainText(expected, { timeout: 3000 });
  };
  await send(compound, "Update Profile");
  await check(receipt).toContainText(/dal makhni/i);
  await check(receipt).toContainText("under ₹300");
  await check(page.locator(".total")).toContainText("₹0");
  await receipt.getByRole("link").click();
  await page.getByLabel("Delivery address").fill("Whitefield, Bengaluru");
  await page.getByLabel("Latitude").fill("12.9698");
  await page.getByLabel("Longitude").fill("77.7500");
  await page.getByLabel("I confirm").check();
  await button("Save profile").click();
  await send("continue", "Which dish");
  const options = (await page.locator(".reply").last().innerText()).match(/D\d{4}/g)!;
  expect(options).toHaveLength(3);
  await check(receipt).toContainText(options[1]);
  await send("Make it two", "Draft updated to 2");
  await check(receipt).toContainText("2 ×");
  await check(page.locator(".total")).toContainText("₹0");
  await send("Make it one", "Draft updated to 1");
  await page.reload();
  await send("second one", "Reply yes");
  await check(page.locator(".review")).toContainText("Whitefield");
  const origin = new URL(page.url()).origin;
  const view = async () =>
    (
      await page.request.post("/api/account/commerce", {
        headers: { origin },
        data: { action: "view" },
      })
    ).json();
  const cart = await view();
  expect(cart.items).toMatchObject([{ id: options[1], quantity: 1 }]);
  expect(cart.total).toBeLessThan(300);
  expect(cart.orders).toHaveLength(0);
  expect(cart.cart.rules.spend).toBe(299);
  await send("No", "dismissed");
  await button("Remove").click();
  await check(page.locator(".total")).toContainText("₹0");
  await send("Order D1807 under 300 and deliver to Whitefield", "Reply yes");
  expect((await view()).items).toMatchObject([{ id: "D1807", quantity: 1 }]);
  await send("No", "dismissed");
  await send("Show my cart", "272");
  expect((await view()).orders).toHaveLength(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  return { login, origin, send };
}

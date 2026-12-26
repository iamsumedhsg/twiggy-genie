import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

for (const width of [390, 1440]) {
  test("Pantry navigation and menu paging at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    async function capture(name: string) {
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(name + ".png") });
    }

    await page.goto("/signup");
    await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
    await page.getByLabel("Password").fill(randomUUID());
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByLabel("Diet").selectOption("veg");
    await page.getByLabel("Default budget").fill("500");
    await page.getByText("Save profile").click();
    await expect(page.getByLabel("Message", { exact: true })).toBeDisabled();
    await capture("chat");
    await page.getByRole("link", { name: "Discover" }).click();
    const first = page.locator(".restaurant").first();
    await expect(first).toBeInViewport();
    await expect(first.locator(".food")).toHaveCount(3);
    await capture("discover");
    const id = await first.locator(".identifier").first().innerText();
    await first.getByRole("button", { name: /More dishes/ }).click();
    await expect(first).not.toContainText(id);
    await first.getByRole("button", { name: /Previous dishes/ }).click();
    await expect(first).toContainText(id);
    await page.getByRole("link", { name: /View cart/ }).click();
    await expect(page.getByText("Your cart is empty.")).toBeInViewport();
    await page.getByRole("link", { name: "Profile" }).click();
    await expect(page.getByText("Recent orders")).toBeVisible();
    await capture("profile");
    await page.getByRole("link", { name: "Chat" }).click();
    await expect(page.getByText("Send message")).toBeInViewport();
  });
}

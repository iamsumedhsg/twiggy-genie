import { expect, test } from "@playwright/test";

const routes = [
  ["/genie", "Genie kitchen", "Your conversation could not be loaded."],
  ["/profile", "Your profile", "Your profile could not be loaded."],
  ["/login", "Welcome back", "Account access is unavailable."],
  ["/signup", "Create an account", "Account access is unavailable."],
];

for (const width of [390, 1440]) {
  test(`page shells and keyboard navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const [index, [route, title, error]] of routes.entries()) {
      await page.goto("/genie");
      await page.keyboard.press("Tab");
      await expect(page.getByText("Skip to content")).toBeFocused();
      for (let step = 0; step < index + 2; step++) await page.keyboard.press("Tab");
      await expect(page.locator(`nav a[href="${route}"]`)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(route + "$"));
      await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
      await expect(page.getByRole("button").first()).toBeDisabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const fixture = page.getByLabel("Development fixture", { exact: true }).filter({ visible: true });
      const select = page.getByRole("combobox");
      await expect(fixture.first()).toBeVisible();
      await select.selectOption("loading");
      await expect(page.getByRole("status").last()).toContainText("…");
      await select.selectOption("error");
      await expect(page.getByText(error)).toBeVisible();
    }
  });
}

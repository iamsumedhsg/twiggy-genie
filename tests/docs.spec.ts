import { test, expect } from "@playwright/test";

test("Public guide, code tabs, search and schema reference", async ({ page, request }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const summary = await request.get("/llms.txt");
  expect(summary.headers()["content-type"]).toContain("text/plain");
  const text = await summary.text();
  expect(text).toContain("place_order");
  expect(text).toContain("https://twiggy-genie-v2.vercel.app/mcp");
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/docs/mcp");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Twiggy MCP guide");
    await page.screenshot({ path: info.outputPath("guide-" + width + ".png") });
    if (width === 1440) {
      await page.getByRole("button", { name: /^Search/ }).click();
      const dialog = page.getByRole("dialog");
      await dialog.locator("input").fill("place_order");
      await expect(dialog).toContainText("place_order");
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      const dark = await page.locator("html").evaluate(el => el.classList.contains("dark"));
      await page.getByLabel("Toggle Theme").click();
      await expect(page.locator("html")).toHaveClass(dark ? /light/ : /dark/);
    }
    await page.getByRole("link", { name: /Run the quickstart/ }).click();
    await page.getByRole("tab", { name: "macOS / Linux" }).click();
    await expect(page.getByText("curl -fsS https://twiggy-genie-v2.vercel.app/api/eval/token")).toBeVisible();
    await page.locator("figure").filter({ hasText: "curl -fsS" }).getByRole("button").click();
    await expect(page.locator("figure button[data-checked]")).toHaveCount(1);
    await page.goto("/docs/mcp/tools/search_restaurants");
    await expect(page.getByText("constraints.spend", { exact: true })).toBeVisible();
    await page.locator("summary").click();
    await page.getByRole("tab", { name: "Annotations" }).click();
    await expect(page.getByText(/"destructiveHint": true/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  const found = await request.get("/api/search?query=place_order");
  expect(await found.text()).toContain("/docs/mcp/tools/place_order");
  expect(errors).toEqual([]);
});

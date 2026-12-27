import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

for (const width of [390,1440]) test("floating cart across pages "+width, async ({page}, info) => {
  await page.setViewportSize({width,height:900});
  await page.goto("/signup");
  await page.getByLabel("Email address").fill(randomUUID()+"@example.org");
  await page.getByLabel("Password").fill(randomUUID());
  await page.getByRole("button",{name:"Create account"}).click();
  await page.getByLabel("Diet").selectOption("veg");
  await page.getByLabel("Default budget").fill("500");
  await page.getByText("Save profile").click();
  await expect(page).toHaveURL(/genie$/);
  await page.goto("/discover");
  await page.getByLabel("Dish name or ID").fill("D2114");
  await page.getByRole("button",{name:"Search menu"}).click();
  await page.getByRole("button",{name:"Add D2114"}).click();
  const trigger = page.getByRole("button",{name:/Your cart/});
  const dialog = page.getByRole("dialog",{name:"Your cart"});
  await expect(trigger).toContainText("₹272");
  await expect(dialog).toHaveCount(0);
  await page.screenshot({path:info.outputPath("floating.png"), animations:"disabled"});
  await trigger.click();
  await expect(dialog.getByText("Preview order")).toBeEnabled();
  await page.screenshot({path:info.outputPath("drawer.png"),animations:"disabled"});
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.mouse.click(5,5);
  await expect(trigger).toBeFocused();
  await expect(page.getByLabel("Dish name or ID")).toHaveValue("D2114");
  await page.emulateMedia({reducedMotion:"reduce"});
  for(const route of ["/orders","/profile","/genie"]) {
    await page.goto(route);
    await expect(trigger).toContainText("₹272");
    await trigger.click();
    await expect(dialog.locator(".total")).toContainText("₹272");
    await expect(dialog).toHaveCSS("animation-name","none");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(page).toHaveURL(new RegExp(route+"$"));
  }
});

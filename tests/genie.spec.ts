import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

const provider = createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const { messages } = JSON.parse(body);
  const { message } = JSON.parse(messages[1].content);
  if (message === "provider down") {
    res.writeHead(503).end();
    return;
  }
  const call = {
    index: 0,
    function: { name: "interpret", arguments: JSON.stringify({ hinglish: false, ...JSON.parse(message) }) },
  };
  res.setHeader("Content-Type", "text/event-stream");
  res.write("data: " + JSON.stringify({ choices: [{ delta: { tool_calls: [call] } }] }) + "\n\n");
  res.end("data: [DONE]\n\n");
});
test.beforeAll(async () => {
  await new Promise<void>((resolve) => provider.listen(3176, "127.0.0.1", resolve));
});
test.afterAll(() => {
  provider.close();
});
for (const width of [390, 1440])
  test("Genie consent and recovery " + width, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/signup");
    await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
    await page.getByLabel("Password").fill(randomUUID());
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByLabel("Diet").selectOption("veg");
    await page.getByLabel("Allergens").fill("peanut");
    await page.getByLabel("Default budget").fill("500");
    await page.getByText("Save profile").click();
    const send = async (input: object | string, output: string) => {
      await page
        .getByLabel("Message", { exact: true })
        .fill(typeof input === "string" ? input : JSON.stringify(input));
      const button = page.getByText("Send message");
      await button.click();
      await expect(page.locator(".reply").last()).toContainText(output);
      await expect(button).toBeEnabled();
    };
    await send(
      { action: "suggest", filters: { minSpice: 4 }, constraints: { spend: 300, minutes: 30 } },
      "D2114",
    );
    await page.reload();
    await send({ action: "add", quantity: 2 }, "₹544 exceeds");
    await send({ action: "limits", constraints: { spend: 600 }, hinglish: true }, "Ho gaya");
    await send({ action: "swap" }, "Masala Dosa (Large)");
    await send({ action: "set", quantity: 3 }, "Which dish");
    await send({ action: "add", filters: { text: "Lemon Rice" } }, "peanut");
    await send({ action: "refuse" }, "override");
    await send({ action: "preview" }, "Over your default");
    await send({ action: "cart" }, "₹544");
    await send("yes", "fresh preview");
    await send({ action: "preview" }, "Over your default");
    await page.getByLabel("Quantity").first().fill("2");
    await page.getByRole("button", { name: "Remove" }).first().click();
    await expect(page.locator(".total")).toContainText("272");
    await send("yes", "fresh preview");
    await expect(page.locator(".cart")).not.toContainText("Order ID");
    await send({ action: "set", quantity: 2 }, "₹544");
    await send({ action: "preview" }, "Over your default");
    await page.reload();
    const request = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/genie"));
    await send("yes", "PLACED");
    const duplicate = await page.request.post("/api/genie", {
      headers: { origin: "http://127.0.0.1:3174" },
      data: (await request).postDataJSON(),
    });
    expect(duplicate.status()).toBe(409);
    await send({ action: "track" }, "Order ");
    await send({ action: "list", filters: { cuisine: "Dessert" } }, "min");
    await send(
      {
        action: "add",
        restaurantName: "Sweet Corner 85",
        filters: { text: "Masala Dosa (Large)" },
        quantity: 8,
        checkout: true,
      },
      "₹2176 exceeds",
    );
    await send({ action: "limits", constraints: { spend: 2200 } }, "₹2176");
    await send("yes", "second time");
    await send("No, rehne do", "dismissed");
    await send("provider down", "interrupted");
    await expect(page.locator(".total")).toContainText("2176");
    await expect(page.locator(".cart").getByText(/Order ID /)).toHaveCount(1);
    await expect(page.locator(".review")).toHaveCount(0);
    await send({ action: "limits", constraints: { allergens: ["soy"] } }, "Restrictions applied");
    await page.getByText("Save dietary preferences").click();
    await expect(page.getByLabel("Allergens")).toHaveValue(/soy/);
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.locator(".total")).toContainText("2176");
  });

import { test, expect } from "@playwright/test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { randomUUID } from "node:crypto";

for (const width of [390, 1440])
  test("Personal MCP and Genie " + width, async ({ page, baseURL }, info) => {
    test.skip(!!info.project.name && info.project.name !== String(width));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/signup");
    await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
    await page.getByLabel("Password").fill(randomUUID());
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByLabel("Diet").selectOption("veg");
    await page.getByLabel("Default budget").fill("500");
    await page.getByText("Save profile").click();
    await expect(page).toHaveURL(/genie$/);
    await page.goto("/profile");
    await expect(page.getByLabel("Server URL")).toHaveValue(baseURL + "/mcp");
    await page.getByText("Reveal token").click();
    const token = await page.locator("code").innerText();
    // Exercise Copy without overwriting the developer's system clipboard.
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (value: string) => {
          if (!value || value !== document.querySelector("code")?.textContent) throw Error("Copy mismatch");
        } },
      });
    });
    await page.getByRole("button", {name: "Copy", exact: true}).click();
    await expect(page.getByText("Copied.", {exact:true})).toBeVisible();
    await page.goto("/genie");
    const transport = new StreamableHTTPClientTransport(new URL("/mcp", baseURL), {
      requestInit: { headers: { Authorization: "Bearer " + token } },
    });
    const client = new Client({ name: "external", version: "1.0.0" });
    try {
      await client.connect(transport);
      const call = async (name: string, args = {}) =>
        (await client.callTool({ name, arguments: args })).structuredContent!;
      await call("add_to_cart", { id: "D2114", quantity: 2 });
      await expect(page.getByLabel("Quantity")).toHaveValue("2",{timeout:15000});
      await expect(page.locator(".total")).toContainText("544");
      const { confirmation } = (await call("preview_order")) as { confirmation: string };
      await page.reload();
      await expect(page.locator(".review")).toContainText("544");
      const { order } = (await call("place_order", { confirmation, accept: true, warnings: true })) as {
        order: { id: string };
      };
      await page.reload();
      await expect(page.getByText("Order ID " + order.id)).toBeVisible();
      await call("cancel_order", { order: order.id });
      await page.reload();
      await expect(page.getByText("CANCELLED")).toBeVisible();
      await page.goto("/profile");
      await page.getByText("Revoke token").click();
      await expect(page.getByText("Token revoked.")).toBeVisible();
      expect(
        (await page.request.post("/mcp", { headers: { Authorization: "Bearer " + token } })).status(),
      ).toBe(401);
    } finally {
      await client.close();
    }
  });

for (const date of ["2025-11-25", "2026-07-28"]) {
  test("MCP " + date, async ({ request, baseURL }) => {
    const { token } = await (
      await request.post("/api/eval/token", {
        data: { city: "Bengaluru", diet: "veg", budget: 500, allergens: ["peanut"] },
      })
    ).json();
    const transport = new StreamableHTTPClientTransport(new URL("/mcp", baseURL), {
      requestInit: { headers: { Authorization: "Bearer " + token } },
    });
    const client = new Client(
      { name: "test", version: "1.0.0" },
      {
        versionNegotiation: { mode: date === "2025-11-25" ? "legacy" : "auto" },
      },
    );
    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      expect(transport.protocolVersion).toBe(date);
      expect(tools.map((t) => t.name)).toEqual([
        "search_restaurants",
        "get_menu",
        "view_cart",
        "add_to_cart",
        "preview_order",
        "place_order",
        "track_order",
        "cancel_order",
      ]);
      for (const tool of tools) {
        expect(tool.outputSchema?.type).toBe("object");
        expect(tool.outputSchema?.anyOf).toContainEqual(
          expect.objectContaining({ required: ["reason", "message"] }),
        );
      }
      const call = async (name: string, args = {}, reason?: string) => {
        const r = await client.callTool({ name, arguments: args });
        const body = JSON.parse(JSON.stringify(r.structuredContent ?? null));
        if (reason) expect(body).toMatchObject({ reason, message: expect.any(String) });
        else expect(body?.reason).toBeUndefined();
        expect(!!r.isError).toBe(!!reason);
        return body;
      };
      const id = "D2114";
      const add = (quantity: number, reason?: string) =>
        call("add_to_cart", { id, quantity, operation: "set" }, reason);
      const restrict = (constraints: object) => call("search_restaurants", { text: id, constraints });
      expect((await call("get_menu", { restaurant: "R085" })).menu[0].items[0]).not.toHaveProperty(
        "description",
      );
      await call("add_to_cart", { id: "D2103" }, "allergen");
      await call("add_to_cart", { id: "D2121" }, "diet");
      await call("add_to_cart", { id, override: true }, "invalid");
      await call("preview_order", {}, "empty");
      await call("place_order", {}, "invalid");
      await restrict({ minutes: 1 });
      await add(1, "time");
      expect((await restrict({ minutes: 30, spend: 300 })).menu[0].items[0].id).toBe(id);
      await add(1);
      await call("add_to_cart",{id:"D2103",replace:id},"allergen");
      expect((await call("view_cart")).items[0]).toMatchObject({id,quantity:1});
      await call("add_to_cart", { id }, "spend");
      await call("add_to_cart", { id: "D0001" }, "restaurant");
      await add(0);
      await restrict({ spend: 3000 });
      await add(2);
      const preview = async () => (await call("preview_order")).confirmation;
      const place = (confirmation: string, extra = {}, reason?: string) =>
        call("place_order", { confirmation, accept: true, warnings: true, ...extra }, reason);
      const old = await preview();
      await place(old, { warnings: false }, "warnings");
      await add(8);
      await place(old, {}, "stale");
      const confirmation = await preview();
      const { challenge } = await place(confirmation);
      expect(challenge).toBeTruthy();
      expect((await place(confirmation)).challenge).toBe(challenge);
      expect((await call("view_cart")).total).toBe(2176);
      const [one, two] = await Promise.all([
        place(confirmation, { challenge }),
        place(confirmation, { challenge }),
      ]);
      const order = one.order.id;
      expect(two.order.id).toBe(order);
      expect((await call("view_cart")).items).toEqual([]);
      expect((await call("track_order", { order })).order.status).toBe("PLACED");
      expect((await call("cancel_order", { order })).order.status).toBe("CANCELLED");
      await restrict({ diet: "jain" });
      await restrict({ diet: "nonveg" });
      await add(1, "diet");
    } finally {
      await client.close();
    }
  });
}

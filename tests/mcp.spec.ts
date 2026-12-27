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
    await page.goto("/genie");
    await expect(page.getByLabel("Message", { exact: true })).toBeEnabled();
    const transport = new StreamableHTTPClientTransport(new URL("/mcp", baseURL), {
      requestInit: { headers: { Authorization: "Bearer " + token } },
    });
    const client = new Client({ name: "external", version: "1.0.0" });
    try {
      await client.connect(transport);
      const call = async (name: string, args = {}) =>
        (await client.callTool({ name, arguments: args })).structuredContent!;
      await call("add_to_cart", { id: "D2114", quantity: 2 });
      await expect(page.locator(".cart")).toContainText("2 × Mysore Masala Dosa", {timeout: 12000});
      await expect(page.locator(".total")).toContainText("544");
      await expect(page.locator(".thread article")).toHaveCount(0);
      await page.goto("/discover#cart");
      await page.getByRole("button", { name: "Refresh" }).click();
      await expect(page.getByLabel("Quantity")).toHaveValue("2");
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
      await expect(page.getByText("CANCELLED", {exact:true})).toBeVisible({timeout:12000});
      await page.getByRole("button",{name:"Close cart"}).click();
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
      const summary = await (await request.get("/llms.txt")).text();
      for (const tool of tools) {
        expect(summary).toContain("/docs/mcp/tools/"+tool.name);
        const entry = summary.split("\n\n").find(block => block.startsWith("## "+tool.name+" "));
        expect(JSON.parse(entry!.split("\nInputs: ")[1])).toEqual(tool.inputSchema);
        const read = ["get_menu", "view_cart", "track_order"].includes(tool.name);
        expect(tool.annotations?.readOnlyHint).toBe(read);
        if (!read) expect(tool.annotations?.destructiveHint).toBe(true);
      }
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
      await call("add_to_cart", { id }, "spend");
      const saved = await call("view_cart");
      const candidate = [{id:"D2118", quantity:1}];
      const quoted = await call("view_cart", {candidate});
      expect(quoted).toMatchObject({items:saved.items,version:saved.version,quote:{items:candidate,total:272}});
      const replacement = [{...candidate[0], price:272}];
      const version = saved.version;
      await call("add_to_cart", {replacement}, "invalid");
      await call("add_to_cart", {version,replacement,id}, "invalid");
      await call("add_to_cart", {version:version-1,replacement}, "stale");
      await call("add_to_cart", {version,replacement:[{...replacement[0],price:271}]}, "price");
      await call("add_to_cart", {version,replacement:[...replacement,...replacement]}, "duplicate");
      for (const [other, reason] of [["D2114","spend"],["D2103","allergen"],["D2121","diet"]]) {
        await call("view_cart", {candidate:[...candidate,{id:other,quantity:1}]}, reason);
        await call("add_to_cart", {version,replacement:[...replacement,{id:other,quantity:1,price:1}]}, reason);
      }
      expect(await call("view_cart")).toEqual(saved);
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

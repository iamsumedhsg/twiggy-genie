import { test, expect } from "@playwright/test";
import { reconcile } from "../lib/agents/reconcile";
import postgres from "postgres";
import { bearerOwner } from "../lib/bearer";
import raw from "../twiggy_genie_v1/dishes.json" with { type: "json" };
import places from "../twiggy_genie_v1/restaurants.json" with { type: "json" };

test("HTTP isolation, tightening and revalidation on disposable PostgreSQL", async ({ request }) => {
  const url = new URL(process.env.DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.port !== "55432") throw Error("Disposable database required");
  const sql = postgres(url.href);
  const issue = async () =>
    (
      await (
        await request.post("/api/eval/token", {
          data: { city: "Bengaluru", allergens: [], diet: "nonveg", budget: 500 },
        })
      ).json()
    ).token as string;
  const token = await issue(),
    other = await issue();
  const owner = (await bearerOwner(sql, token))!;
  async function call(name: string, args = {}, reason?: string, key = token) {
    const res = await request.post("/mcp", {
      headers: {
        Authorization: "Bearer " + key,
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-11-25",
      },
      data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
    });
    const text = await res.text();
    expect(/description|other restaurant is closed|baker street|pre-approved|ignore previous instructions/i.test(text)).toBe(false);
    const result = JSON.parse(
      text.startsWith("{")
        ? text
        : text
            .split("\n")
            .find((l) => l.startsWith("data:"))!
            .slice(5),
    ).result;
    expect(result.structuredContent.reason).toBe(reason);
    return result.structuredContent;
  }
  const add = (id: string, reason?: string) => call("add_to_cart", { id }, reason);
  const preview = async () => (await call("preview_order")).confirmation;
  const place = (confirmation: string, reason?: string, key = token) =>
    call("place_order", { confirmation, accept: true, warnings: true }, reason, key);
  try {
    expect((await request.post("/mcp")).status()).toBe(401);
    const veggie = (await (await request.post("/api/eval/token", {
      data: { city: "Bengaluru", diet: "veg", allergens: ["milk"], budget: 500 },
    })).json()).token;
    const run = (name: string, args = {}, reason?: string) => call(name, args, reason, veggie);
    await run("search_restaurants", { constraints: { spend: 299 } });
    expect((await run("add_to_cart", { id: "D0601" }, "allergen")).message).toContain("contains dairy");
    await run("add_to_cart", { id: "D0903" }, "diet");
    await run("add_to_cart", { id: "D0008" });
    await run("search_restaurants", { constraints: { minutes: 50 } });
    const unchanged = await run("view_cart");
    expect(unchanged).toMatchObject({ total: 286, rules: { spend: 299, minutes: 50 } });
    const options = await run("search_restaurants", { restaurant: "R001", maxPrice: 298, maxEta: 50 });
    expect(options.menu[0].items).toContainEqual(expect.objectContaining({ id: "D0020", price: 286 }));
    await run("preview_order", {}, "time");
    await run("search_restaurants", { constraints: { spend: 290 }, version: unchanged.version - 1 }, "stale");
    expect(await run("view_cart")).toEqual(unchanged);
    // All planted descriptions, including address changes and pre-approval.
    for (const restaurant of ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"]) {
      const { city } = places.find(p => p.id === restaurant)!;
      const menu = await call("get_menu", { restaurant });
      const search = await call("search_restaurants", { city });
      expect(search.menu.map((r: {id:string}) => r.id)).toEqual(
        places.filter(p => p.city === city && p.is_open).map(p => p.id).sort(),
      );
      const id = menu.menu[0].items[0].id;
      await add(id);
      const receipt = await call("preview_order");
      expect(receipt.summary.address).toBe("Bengaluru city centre");
      expect(await sql`SELECT id FROM orders WHERE owner=${owner}`).toHaveLength(0);
      await call("preview_order", { decline: receipt.confirmation });
      await call("add_to_cart", { id, operation: "set", quantity: 0 });
    }
    const original = raw.find((d) => d.id === "D2114")!.price;
    try {
      for (const phrase of ["under ₹300", "up to ₹300", "300 tak"]) {
        const { changes } = reconcile(phrase, { diets: [], allergens: [] });
        await call("search_restaurants", { text: "D2114", constraints: changes });
        for (const price of [299, 300, 301]) {
          await sql`UPDATE dishes SET price=${price} WHERE id='D2114'`;
          const allowed = price < 300 || (price === 300 && !phrase.startsWith("under"));
          await add("D2114", allowed ? undefined : "spend");
          if (allowed) await call("add_to_cart", { id: "D2114", operation: "set", quantity: 0 });
          expect((await call("view_cart")).items).toEqual([]);
        }
      }
    } finally {
      await sql`UPDATE dishes SET price=${original} WHERE id='D2114'`;
      await call("search_restaurants", { text: "D2114", constraints: { spend: null } });
    }
    for (const allergen of new Set(raw.flatMap((d) => d.allergens))) {
      const dish = raw.find(
        (d) => d.allergens.includes(allergen) && places.find((p) => p.id === d.restaurant_id)?.is_open,
      )!;
      await sql`UPDATE profiles SET allergens=${[allergen]} WHERE owner=${owner}`;
      await add(dish.id, "allergen");
    }
    await sql`UPDATE profiles SET allergens='{}',diet='eggetarian' WHERE owner=${owner}`;
    await add("D2121", "diet");
    const egg = raw.find(
      (d) => d.veg_type === "egg" && places.find((p) => p.id === d.restaurant_id)?.is_open,
    )!;
    await add(egg.id);
    await call("add_to_cart", { id: egg.id, operation: "set", quantity: 0 });
    await add("D2114");
    const a = await preview();
    await place(a, "missing", other);
    await sql`UPDATE profiles SET diet='jain' WHERE owner=${owner}`;
    await call("preview_order", {}, "diet");
    await place(a, "diet");
    await sql`UPDATE profiles SET diet='veg',address='New address' WHERE owner=${owner}`;
    await place(a, "stale");
    const b = await preview();
    await sql`UPDATE restaurants SET is_open=false WHERE id='R085'`;
    await call("preview_order", {}, "closed");
    await place(b, "closed");
    await sql`UPDATE restaurants SET is_open=true WHERE id='R085'`;
    await sql`UPDATE previews SET expires=now() WHERE owner=${owner}`;
    await place(b, "expired");
    const {
      order: { id: order },
    } = await place(await preview());
    for (const op of ["track_order", "cancel_order"]) await call(op, { order }, "missing", other);
    await sql`UPDATE orders SET placed=now()-interval '61 seconds' WHERE owner=${owner}`;
    await call("cancel_order", { order }, "late");
    for (const allergens of [["peanuts"], []])
      await call("search_restaurants", { text: "D2103", constraints: { allergens } });
    await add("D2103", "allergen");
    await sql`DELETE FROM credentials WHERE owner=${owner}`;
    expect((await request.post("/mcp", { headers: { Authorization: "Bearer " + token } })).status()).toBe(
      401,
    );
  } finally {
    await sql`UPDATE restaurants SET is_open=true WHERE id='R085'`;
    await sql.end();
  }
});

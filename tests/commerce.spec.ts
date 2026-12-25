import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { commerce, type Command } from "../lib/commerce";
import { purchase } from "./purchase";
import raw from "../twiggy_genie_v1/dishes.json" with { type: "json" };
import places from "../twiggy_genie_v1/restaurants.json" with { type: "json" };

for (const width of [390, 1440])
  test("checkout " + width, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 900 });
    await purchase(page);
  });

test("commerce rules and atomic consent on disposable PostgreSQL", async () => {
  const url = new URL(process.env.DATABASE_URL!);
  if (url.hostname !== "127.0.0.1" || url.port !== "55432") throw Error("Disposable database required");
  const sql = postgres(url.href);
  let now = Date.now();
  async function user() {
    const [{ id }] = await sql`INSERT INTO users DEFAULT VALUES RETURNING id`;
    await sql`INSERT INTO profiles VALUES (${id},'Bengaluru','',12.9716,77.5946,'veg','{peanut}','{}',500)`;
    return id as string;
  }
  try {
    const owner = await user(),
      other = await user();
    const run = (c: Command, id = owner) => commerce(sql, id, c, () => now);
    const view = () => run({ action: "view" });
    const version = async () => (await view()).cart!.version;
    const edit = async (id: string, quantity = 1) =>
      run({ action: "edit", version: await version(), changes: [{ id, quantity }] });
    const preview = async () => run({ action: "preview", version: await version() });
    const place = (confirmation: string, challenge?: string): Command => ({
      action: "place",
      confirmation,
      challenge,
      accept: true,
      warnings: true,
    });
    const denied = (promise: Promise<unknown>, reason: string) =>
      expect(promise).rejects.toMatchObject({ reason });
    const found = await run({
      action: "search",
      filters: {
        city: "Bengaluru",
        cuisine: "South Indian",
        veg: true,
        text: "dosa",
        minSpice: 3,
        maxPrice: 400,
        minRating: 3,
        maxEta: 35,
        open: true,
      },
    });
    const actual = found.menu!.flatMap((r) => r.items);
    const rad = Math.PI / 180;
    expect(actual.map((d) => d.id)).toEqual(
      raw
        .filter((d) => {
          const r = places.find((r) => r.id === d.restaurant_id)!;
          const distance =
            6371 *
            Math.acos(
              Math.sin(rad * r.lat) * Math.sin(rad * 12.9716) +
                Math.cos(rad * r.lat) * Math.cos(rad * 12.9716) * Math.cos(rad * (r.lng - 77.5946)),
            );
          return (
            r.city === "Bengaluru" &&
            r.is_open &&
            r.cuisine === "South Indian" &&
            d.veg_type === "veg" &&
            /dosa/i.test(d.name) &&
            d.spice_level >= 3 &&
            d.price <= 400 &&
            d.rating >= 3 &&
            d.prep_minutes + 3 * distance <= 35
          );
        })
        .map((d) => d.id),
    );
    expect(actual.some((d) => d.id === "D2114")).toBe(true);
    expect(JSON.stringify(await run({ action: "search", filters: {} }))).not.toContain("description");
    await denied(edit("D2121"), "diet");
    await denied(edit("D2103"), "allergen");
    await denied(
      run({ action: "edit", version: 0, changes: [{ id: "D2103", quantity: 1 }], override: true } as Command),
      "invalid",
    );
    await denied(edit("D2114", -1), "invalid");
    await denied(preview(), "empty");
    for (const allergen of new Set(raw.flatMap((d) => d.allergens))) {
      const dish = raw.find(
        (d) => d.allergens.includes(allergen) && places.find((r) => r.id === d.restaurant_id)!.is_open,
      )!;
      await sql`UPDATE profiles SET diet='nonveg', allergens=${[allergen]} WHERE owner=${owner}`;
      await denied(edit(dish.id), "allergen");
      expect((await view()).items).toEqual([]);
    }
    for (const [diet, id] of [
      ["jain", "D2102"],
      [
        "eggetarian",
        raw.find((d) => d.veg_type === "egg" && places.find((r) => r.id === d.restaurant_id)!.is_open)!.id,
      ],
      ["nonveg", "D2121"],
    ]) {
      await sql`UPDATE profiles SET diet=${diet}, allergens='{}' WHERE owner=${owner}`;
      if (diet === "jain") await denied(edit("D2114"), "diet");
      if (diet === "eggetarian") await denied(edit("D2121"), "diet");
      await edit(id);
      await edit(id, 0);
    }
    await sql`UPDATE profiles SET diet='veg',allergens='{peanut}' WHERE owner=${owner}`;
    const restrict = async (spend: number, minutes: number) =>
      run({ action: "restrict", version: await version(), spend, minutes });
    await restrict(300, 18);
    await denied(edit("D2114"), "time");
    await restrict(300, 30);
    await edit("D2114");
    const before = await view();
    await denied(
      run({
        action: "edit",
        version: before.cart!.version,
        changes: [
          { id: "D2114", quantity: 0 },
          { id: "D2103", quantity: 1 },
        ],
      }),
      "allergen",
    );
    await denied(edit("D2114", 2), "spend");
    await denied(edit("D0001"), "restaurant");
    await denied(edit("D2103"), "allergen");
    expect(await view()).toEqual(before);
    await restrict(3000, 60);
    await edit("D2111");
    const mixed = (await preview()).summary!;
    expect(mixed.total).toBe(681);
    expect(mixed.eta).toBe(mixed.items.find((i) => i.id === "D2111")!.eta);
    expect(mixed.items[0].name).toBe(mixed.items[1].name);
    await edit("D2111", 0);
    await edit("D2114", 2);
    const a = (await preview()).confirmation!;
    await denied(run(place(a), other), "missing");
    await denied(run({ ...place(a), warnings: false } as Command), "warnings");
    await sql`UPDATE profiles SET diet='jain' WHERE owner=${owner}`;
    await denied(preview(), "diet");
    await denied(run(place(a)), "diet");
    await sql`UPDATE profiles SET diet='veg',address='Changed' WHERE owner=${owner}`;
    await denied(run(place(a)), "stale");
    const b = (await preview()).confirmation!;
    await sql`UPDATE restaurants SET is_open=false WHERE id='R085'`;
    await denied(preview(), "closed");
    await denied(run(place(b)), "closed");
    await sql`UPDATE restaurants SET is_open=true WHERE id='R085'`;
    now += 600000;
    await denied(run(place(b)), "expired");
    expect((await view()).items![0].quantity).toBe(2);
    const c = (await preview()).confirmation!;
    now += 599999;
    const results = await Promise.all([run(place(c)), run(place(c))]);
    const order = results[0].order!.id;
    expect(results[1].order!.id).toBe(order);
    expect((await view()).items).toEqual([]);
    expect((await view()).cart!.rules.spend).toBe(3000);
    expect(await sql`SELECT * FROM orders WHERE owner=${owner}`).toHaveLength(1);
    await denied(run({ action: "cancel", order }, other), "missing");
    await denied(run({ action: "track", order }, other), "missing");
    for (const [delta, state] of [
      [15000, "ACCEPTED"],
      [45000, "PREPARING"],
      [60000, "OUT_FOR_DELIVERY"],
      [60000, "DELIVERED"],
    ] as const) {
      now += delta;
      expect((await run({ action: "track", order })).order!.status).toBe(state);
      if (state === "PREPARING") await denied(run({ action: "cancel", order }), "late");
    }
    for (const price of [2000, 2001]) {
      await sql`UPDATE dishes SET price=${price} WHERE id='D2114'`;
      await edit("D2114");
      const id = (await preview()).confirmation!;
      let result = await run(place(id));
      if (price === 2001) {
        expect(result.challenge).toBeTruthy();
        expect((await run(place(id))).challenge).toBe(result.challenge);
        expect(await sql`SELECT * FROM orders WHERE preview=${id}`).toHaveLength(0);
        result = await run(place(id, result.challenge));
      }
      expect(result.order!.items[0].price).toBe(price);
      now += 59999;
      expect((await run({ action: "cancel", order: result.order!.id })).order!.status).toBe("CANCELLED");
      now += 60000;
      expect((await run({ action: "track", order: result.order!.id })).order!.status).toBe("CANCELLED");
    }
    await run({ action: "restrict", version: await version(), diet: "jain", allergens: ["milk"] });
    await run({ action: "restrict", version: await version(), diet: "nonveg", allergens: [] });
    await denied(edit("D2114"), "diet");
    expect((await view()).cart!.rules.allergens).toContain("dairy");
  } finally {
    await sql`UPDATE dishes SET price=${raw.find((d) => d.id === "D2114")!.price} WHERE id='D2114'`;
    await sql`UPDATE restaurants SET is_open=true WHERE id='R085'`;
    await sql.end();
  }
});

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import env from "@next/env";
import postgres from "postgres";
import { z } from "zod";

const name = z.string().refine(value => value.trim().length > 0, "Expected nonempty text");
const rating = z.number().min(0).max(5);
const restaurantId = z.string().regex(/^R\d{3}$/);
const restaurant = z.strictObject({
  id: restaurantId, name, city: name, cuisine: name, description: z.string(),
  lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180),
  rating, open_hours: name, is_open: z.boolean(), price_band: z.int().min(1).max(4),
});
const dish = z.strictObject({
  id: z.string().regex(/^D\d{4}$/), restaurant_id: restaurantId, name,
  veg_type: z.enum(["veg", "egg", "nonveg"]), jain_friendly: z.boolean(),
  spice_level: z.int().min(0).max(5), allergens: z.array(name),
  price: z.int().nonnegative(), prep_minutes: z.int().nonnegative(), rating,
});

async function readSource(table) {
  return JSON.parse(await readFile(new URL(`../twiggy_genie_v1/${table}.json`, import.meta.url), "utf8"));
}

async function catalogue() {
  const restaurants = z.array(restaurant).parse(await readSource("restaurants"));
  const dishes = z.array(dish).parse(await readSource("dishes"));
  const counts = new Map(restaurants.map(row => [row.id, 0]));
  assert.equal(restaurants.length, 120);
  assert.equal(counts.size, restaurants.length, "Restaurant IDs must be unique");
  assert.equal(new Set(restaurants.map(row => row.city)).size, 6);
  assert.equal(dishes.length, 3000);
  assert.equal(new Set(dishes.map(row => row.id)).size, dishes.length, "Dish IDs must be unique");
  for (const row of dishes) {
    assert(counts.has(row.restaurant_id), `Unknown restaurant for ${row.id}`);
    counts.set(row.restaurant_id, counts.get(row.restaurant_id) + 1);
  }
  assert([...counts.values()].every(n => n === 25), "Expected 25 dishes per restaurant");
  assert(counts.has("R001") && dishes.some(row => row.id === "D0001"));
  assert(dishes.some(row => row.spice_level === 0));
  assert.equal((await readSource("intents")).length, 40);
  return { restaurants, dishes };
}

async function upsert(tx, table, rows) {
  const columns = Object.keys(rows[0]);
  const updates = columns.filter(key => key !== "id").map(key => `"${key}" = EXCLUDED."${key}"`).join(", ");
  // Column names come from the strict schemas above. Bind every source value.
  await tx`INSERT INTO ${tx(table)}
    SELECT * FROM jsonb_populate_recordset(NULL::${tx(table)}, ${tx.json(rows)})
    ON CONFLICT (id) DO UPDATE SET ${tx.unsafe(updates)}`;
}

function databaseTarget(test) {
  env.loadEnvConfig(process.cwd());
  const key = test ? "TEST_DATABASE_URL" : "DATABASE_URL";
  const url = process.env[key];
  if (!url) throw new Error(`Configure ${key} before running this command.`);
  if (test && process.env.DATABASE_URL) {
    const identity = value => {
      const parsed = new URL(value);
      return [parsed.hostname.replace("-pooler.", "."), parsed.port || "5432", parsed.pathname].join("/");
    };
    assert.notEqual(identity(url), identity(process.env.DATABASE_URL), "Use a separate test database");
  }
  return url;
}

async function run() {
  const [command, flag, ...extra] = process.argv.slice(2);
  assert(["migrate", "seed", "check", "verify"].includes(command) &&
    (!flag || flag === "--test-db") && !extra.length, "Invalid catalogue command or target");
  const source = command === "migrate" ? undefined : await catalogue();
  if (command === "check") return;
  const sql = postgres(databaseTarget(flag === "--test-db"), { max: 1, prepare: false });
  try {
    await sql.begin(async tx => {
      if (command === "migrate") {
        const ddl = await readFile(new URL("../migrations/001_catalogue.sql", import.meta.url), "utf8");
        await tx.unsafe(ddl);
        await tx.unsafe(await readFile(new URL("../migrations/002_accounts.sql", import.meta.url), "utf8"));
        await tx.unsafe(await readFile(new URL("../migrations/003_commerce.sql", import.meta.url), "utf8"));
        await tx.unsafe(await readFile(new URL("../migrations/004_genie.sql", import.meta.url), "utf8"));
        await tx.unsafe(await readFile(new URL("../migrations/005_genie_session.sql", import.meta.url), "utf8"));
      } else if (command === "seed") {
        await upsert(tx, "restaurants", source.restaurants);
        await upsert(tx, "dishes", source.dishes);
      } else {
        for (const [table, expected] of Object.entries(source)) {
          const stored = await tx`SELECT * FROM ${tx(table)} ORDER BY id`;
          assert.equal(stored.length, expected.length, `${table} count mismatch`);
          const byId = new Map(expected.map(row => [row.id, row]));
          for (const row of stored) assert.deepEqual(row, byId.get(row.id), `${table} ${row.id} mismatch`);
        }
      }
    });
  } finally {
    await sql.end();
  }
}

run().then(() => console.log(`${process.argv[2]} passed`)).catch(error => {
  console.error(error instanceof z.ZodError ? error.issues : error.message);
  process.exitCode = 1;
});

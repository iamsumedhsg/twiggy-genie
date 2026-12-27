import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { ISql, Sql } from "postgres";
import { z } from "zod";
import { diets, evalProfile, restrictions, type Profile } from "./profile";
import { dishes, filters, groupMenu, type Dish } from "./menu";

const limit = z.int().positive().nullable().optional();
const version = z.int().nonnegative();
export const edit = z.strictObject({
  id: z.string().regex(/^D\d{4}$/),
  quantity: z.int().min(0).max(2147483647),
});
export const basketLine = edit.extend({ quantity: edit.shape.quantity.positive() });
export const pricedLine = basketLine.extend({ price: z.int().nonnegative() });
export const constraints = z.strictObject({
  spend: limit,
  minutes: limit,
  diet: z.enum(diets).optional(),
  allergens: evalProfile.shape.allergens.optional(),
});
export const placement = z.strictObject({
  confirmation: z.uuid(),
  accept: z.literal(true),
  warnings: z.boolean(),
  challenge: z.uuid().optional(),
});
export const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("search"), filters, eligible: z.boolean().optional() }),
  z.strictObject({ action: z.literal("view") }),
  z.strictObject({ action: z.literal("quote"), version, lines: z.array(basketLine).min(1).max(100) }),
  z.strictObject({ action: z.literal("replace"), version, lines: z.array(pricedLine).min(1).max(100) }),
  z.strictObject({ action: z.literal("edit"), version, changes: z.array(edit).min(1).max(100) }),
  constraints.extend({ action: z.literal("restrict"), version }),
  z.strictObject({ action: z.literal("preview"), version }),
  z.strictObject({ action: z.literal("decline"), confirmation: z.uuid() }),
  placement.extend({ action: z.literal("place") }),
  z.strictObject({ action: z.enum(["track", "cancel"]), order: z.uuid() }),
]);
export type Command = z.infer<typeof command>;
type Rules = { diets: string[]; allergens: string[]; spend?: number | null; minutes?: number | null };
type Line = Dish & { quantity: number };
export class Refusal extends Error {
  constructor(
    public reason: string,
    message: string,
  ) {
    super(message);
  }
}
function refuse(reason: string, message: string): never {
  throw new Refusal(reason, message);
}

function totals(items: Line[]) {
  const total = items.reduce((sum, d) => sum + d.price * d.quantity, 0);
  const eta = Math.max(0, ...items.map((d) => d.eta));
  if (!Number.isSafeInteger(total)) refuse("quantity", "Reduce the quantity to calculate an exact total.");
  return { total, eta };
}

function evaluate(profile: Profile, rules: Rules, items: Line[]) {
  const allergens = new Set([...profile.allergens, ...rules.allergens]);
  for (const d of items) {
    if (d.restaurant_id !== items[0].restaurant_id)
      refuse("restaurant", "Finish or empty your cart before adding from another restaurant.");
    if (!d.is_open) refuse("closed", "This restaurant is closed. Remove its dishes to continue.");
    for (const diet of [profile.diet, ...rules.diets]) {
      const allowed =
        diet === "nonveg" ||
        (diet === "jain"
          ? d.jain_friendly
          : d.veg_type === "veg" || (diet === "eggetarian" && d.veg_type === "egg"));
      if (!allowed) refuse("diet", d.name + " does not fit your " + diet + " diet.");
    }
    const conflict = d.allergens.find((a) => allergens.has(a));
    if (conflict) refuse("allergen", d.name + " contains " + conflict + ". Choose another dish.");
  }
  const { total, eta } = totals(items);
  if (rules.spend && total > rules.spend) refuse("spend", "This exceeds your ₹" + rules.spend + " limit.");
  if (rules.minutes && eta > rules.minutes)
    refuse("time", "Delivery exceeds your " + rules.minutes + " minute limit.");
  const warnings: string[] = [];
  if (total > profile.budget) warnings.push("Over your default budget of ₹" + profile.budget + ".");
  if (profile.unsupported.length)
    warnings.push("We cannot check for " + profile.unsupported.join(", ") + ".");
  return { items, total, eta, address: profile.address || profile.city + " city centre", warnings };
}

export function lifecycle(ms: number, cancelled: boolean) {
  return cancelled
    ? "CANCELLED"
    : ms < 15000
      ? "PLACED"
      : ms < 60000
        ? "ACCEPTED"
        : ms < 120000
          ? "PREPARING"
          : ms < 180000
            ? "OUT_FOR_DELIVERY"
            : "DELIVERED";
}
type OrderRow = { id: string; placed: Date; cancelled: boolean; items: Line[] };
function status(row: OrderRow, now: number) {
  return { id: row.id, status: lifecycle(now - row.placed.getTime(), row.cancelled), items: row.items };
}

// Include previously active IDs for one last update after cancellation or delivery.
export async function deliveryUpdates(sql: ISql, owner: string, known: string[] = []) {
  const rows = await sql<Pick<OrderRow,"id"|"placed"|"cancelled">[]>
    `SELECT id,placed,cancelled FROM orders WHERE owner=${owner}
      AND ((NOT cancelled AND placed > now() - interval '180 seconds')
        ${known.length ? sql`OR id IN ${sql(known)}` : sql``})
      ORDER BY placed DESC, id DESC`;
  const now = Date.now();
  return rows.map(row => ({id: row.id, status: lifecycle(now - row.placed.getTime(), row.cancelled)}));
}

// Keep original checkout details independent of later profile and menu edits.
export async function receipts(sql: ISql, owner: string, clock = Date.now, recent = false) {
  const rows = await sql<(OrderRow & { address: string; eta: number; total: number })[]>
    `SELECT o.id,o.placed,o.cancelled,o.items,
      p.snapshot #>> '{summary,address}' AS address,
      (p.snapshot #>> '{summary,eta}')::float8 AS eta,
      (p.snapshot #>> '{summary,total}')::float8 AS total
    FROM orders o JOIN previews p ON p.id=o.preview AND p.owner=o.owner
    WHERE o.owner=${owner} ORDER BY o.placed DESC, o.id DESC LIMIT ${recent ? 10 : null}`;
  const now = clock();
  return rows.map(row => ({
    ...status(row, now), placed: row.placed.toISOString(),
    address: row.address, eta: row.eta, total: row.total,
  }));
}
export type Receipt = Awaited<ReturnType<typeof receipts>>[number];

// The principal comes only from the authenticated adapter. Serialize changes per cart.
export async function commerce(sql: Sql, owner: string, input: Command, clock = Date.now) {
  const parsed = command.safeParse(input);
  if (!parsed.success) refuse("invalid", "Check the requested action, quantities and confirmation details.");
  const c = parsed.data;
  return sql.begin(async (tx) => {
    const [p] = await tx<Profile[]>`SELECT city,address,lat,lng,budget,diet,allergens,unsupported
      FROM profiles WHERE owner=${owner} FOR SHARE`;
    if (!p) refuse("profile", "Complete your profile first.");
    if (c.action === "search") {
      const rows = await dishes(tx, p, c.filters);
      if (!c.eligible) return { menu: groupMenu(rows) };
      const [current] = await tx<{ rules: Rules }[]>`SELECT rules FROM carts WHERE owner=${owner} FOR SHARE`;
      const active = current?.rules ?? { diets: [], allergens: [] };
      return {
        menu: groupMenu(
          rows.filter((d) => {
            try {
              evaluate(p, active, [{ ...d, quantity: 1 }]);
              return true;
            } catch (error) {
              if (error instanceof Refusal) return false;
              throw error;
            }
          }),
        ),
      };
    }
    if ("order" in c) {
      const [row] = await tx<
        OrderRow[]
      >`SELECT * FROM orders WHERE owner=${owner} AND id=${c.order} FOR UPDATE`;
      if (!row) refuse("missing", "Order not found.");
      const now = clock();
      if (c.action === "cancel" && !row.cancelled) {
        if (!["PLACED", "ACCEPTED"].includes(status(row, now).status))
          refuse("late", "Preparation has started. It is too late to cancel.");
        await tx`UPDATE orders SET cancelled=true WHERE owner=${owner} AND id=${row.id}`;
        row.cancelled = true;
      }
      return { order: status(row, now) };
    }

    await tx`INSERT INTO carts(owner) VALUES (${owner}) ON CONFLICT DO NOTHING`;
    const [cart] = await tx<
      { version: number; rules: Rules }[]
    >`SELECT version,rules FROM carts WHERE owner=${owner} FOR UPDATE`;
    if ("version" in c && c.version !== cart.version)
      refuse("stale", "Cart changed. Refresh before continuing.");
    const { rules } = cart;
    if (c.action === "restrict") {
      if (c.spend !== undefined) rules.spend = c.spend;
      if (c.minutes !== undefined) rules.minutes = c.minutes;
      if (c.diet && !rules.diets.includes(c.diet)) rules.diets.push(c.diet);
      const extra = restrictions(c.allergens ?? []);
      if (extra.unsupported.length)
        refuse("unsupported", "We cannot check for " + extra.unsupported.join(", ") + ".");
      rules.allergens = [...new Set([...rules.allergens, ...extra.allergens])];
      await tx`UPDATE carts SET rules=${tx.json(rules)}, version=version+1 WHERE owner=${owner}`;
      return { updated: true };
    }
    const [preview] =
      "confirmation" in c
        ? await tx`SELECT * FROM previews
      WHERE owner=${owner} AND id=${c.confirmation} FOR UPDATE`
        : [];
    if ("confirmation" in c) {
      if (!preview || preview.stage === "declined") refuse("missing", "No active confirmation found.");
      if (preview.stage === "consumed") {
        if (c.action === "decline") refuse("consumed", "Order already placed. Check tracking.");
        const [row] = await tx<
          OrderRow[]
        >`SELECT * FROM orders WHERE owner=${owner} AND preview=${preview.id}`;
        return { order: status(row, clock()) };
      }
      if (c.action === "decline") {
        await tx`UPDATE previews SET stage='declined' WHERE owner=${owner} AND id=${preview.id}`;
        return { declined: true };
      }
      if (preview.version !== cart.version) refuse("stale", "Cart changed. Preview again.");
    }
    const saved = await tx<
      { dish: string; quantity: number }[]
    >`SELECT dish,quantity FROM cart_lines WHERE owner=${owner}`;
    const quantities = new Map(saved.map((row) => [row.dish, row.quantity]));
    if (c.action === "quote" || c.action === "replace") {
      quantities.clear();
      for (const { id, quantity } of c.lines) {
        if (quantities.has(id)) refuse("duplicate", "Specify each dish once.");
        quantities.set(id, quantity);
      }
    }
    if (c.action === "edit")
      for (const { id, quantity } of c.changes) {
        if (quantity) quantities.set(id, quantity);
        else if (!quantities.delete(id)) refuse("missing", "That dish is not in your cart.");
      }
    const rows = await dishes(tx, p, {}, [...quantities.keys()]);
    if (rows.length !== quantities.size) refuse("missing", "Dish not found.");
    const items = rows.map((d) => ({ ...d, quantity: quantities.get(d.id)! }));
    if (c.action === "view") {
      const orders = await receipts(tx, owner, clock, true);
      const [pending] = await tx`SELECT id,challenge,snapshot,expires FROM previews WHERE owner=${owner}
        AND version=${cart.version} AND stage IN ('pending','second') AND expires>${new Date(clock())}
        ORDER BY expires DESC LIMIT 1`;
      const { total, eta } = totals(items);
      return {
        cart,
        budget: p.budget,
        address: p.address || p.city + " city centre",
        items,
        total,
        eta,
        orders,
        pending: pending && isDeepStrictEqual(pending.snapshot.profile, p)
          ? {
              id: String(pending.id),
              challenge: pending.challenge as string | null,
              expires: pending.expires as Date,
              summary: pending.snapshot.summary as ReturnType<typeof evaluate>,
            }
          : null,
      };
    }
    const summary = evaluate(p, rules, items);
    if (c.action === "quote") return { quote: summary };
    if (c.action === "replace") {
      const prices = new Map(c.lines.map(line => [line.id, line.price]));
      if (items.some(item => prices.get(item.id) !== item.price))
        refuse("price", "Prices changed. Request the basket again to review current prices.");
    }
    if (c.action === "edit" || c.action === "replace") {
      await tx`DELETE FROM cart_lines WHERE owner=${owner}`;
      if (items.length)
        await tx`INSERT INTO cart_lines ${tx(items.map(({ id, quantity }) => ({ owner, dish: id, quantity })))}`;
      await tx`UPDATE carts SET restaurant=${items[0]?.restaurant_id ?? null},version=version+1 WHERE owner=${owner}`;
      return { summary, version: cart.version + 1 };
    }
    if (!items.length) refuse("empty", "Add a dish first.");
    const snapshot = { summary, profile: p, rules };
    if (c.action === "preview") {
      await tx`UPDATE previews SET stage='declined' WHERE owner=${owner} AND stage IN ('pending','second')`;
      const expires = new Date(clock() + 600000);
      const [created] = await tx`INSERT INTO previews(owner,version,snapshot,expires)
        VALUES (${owner},${cart.version},${tx.json(snapshot)},${expires}) RETURNING id`;
      return { summary, confirmation: String(created.id), expires };
    }
    if (c.action !== "place") refuse("invalid", "Choose an action.");
    const now = clock();
    if (now >= preview.expires.getTime()) refuse("expired", "Confirmation expired. Preview again.");
    if (!isDeepStrictEqual(snapshot, preview.snapshot))
      refuse("stale", "Delivery details or terms changed. Preview again.");
    if (summary.warnings.length && !c.warnings)
      refuse("warnings", "Accept the warnings before placing this order.");
    if (summary.total > 2000) {
      if (!preview.challenge) {
        const challenge = randomUUID();
        await tx`UPDATE previews SET stage='second',challenge=${challenge} WHERE id=${preview.id} AND owner=${owner}`;
        return { challenge };
      }
      if (c.challenge !== preview.challenge) return { challenge: String(preview.challenge) };
    }
    const [order] = await tx<OrderRow[]>`INSERT INTO orders(owner,preview,placed,items)
      VALUES (${owner},${preview.id},${new Date(now)},${tx.json(items)}) RETURNING *`;
    await tx`UPDATE previews SET stage='consumed' WHERE id=${preview.id} AND owner=${owner}`;
    await tx`DELETE FROM cart_lines WHERE owner=${owner}`;
    await tx`UPDATE carts SET restaurant=NULL,version=version+1 WHERE owner=${owner}`;
    return { order: status(order, now) };
  });
}
export type Result = Awaited<ReturnType<typeof commerce>>;
export type View = Extract<Result, { cart: unknown }>;

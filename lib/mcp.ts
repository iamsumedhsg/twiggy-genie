import { Server, type Tool } from "@modelcontextprotocol/server";
import type { Sql } from "postgres";
import { z } from "zod";
import { commerce, Refusal, edit, basketLine, pricedLine, constraints, placement, type Command } from "./commerce";
import { filters } from "./menu";

const dish = z.object({
  id: z.string(),
  name: z.string(),
  restaurant_id: z.string(),
  restaurant: z.string(),
  cuisine: z.string(),
  city: z.string(),
  is_open: z.boolean(),
  stars: z.number(),
  price: z.number(),
  rating: z.number(),
  veg_type: z.string(),
  jain_friendly: z.boolean(),
  allergens: z.array(z.string()),
  spice_level: z.number(),
  prep_minutes: z.number(),
  eta: z.number(),
});
const items = z.array(dish.extend({ quantity: z.int() }));
const menu = z.object({ menu: z.array(z.object({ id: z.string(), items: z.array(dish) })) });
const totals = z.object({ items, total: z.number(), eta: z.number() });
const cart = totals.extend({
  latestOrder: z.uuid().optional(),
  repeatOrder: z.uuid().optional(),
  quote: totals.optional(),
  version: z.int(),
  rules: z.object({
    diets: z.array(z.string()),
    allergens: z.array(z.string()),
    spend: z.number().describe("Maximum cart total in INR, inclusive").nullish(),
    minutes: z.number().describe("Maximum delivery time in minutes, inclusive").nullish(),
  }),
});
const order = z.object({
  order: z.object({
    id: z.uuid(),
    items,
    status: z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]),
  }),
});
const receipt = z.object({
  confirmation: z.uuid(),
  expires: z.iso.datetime(),
  summary: totals.extend({ address: z.string(), warnings: z.array(z.string()) }),
});
const failure = z.object({ reason: z.string(), message: z.string() });
const orderId = z.strictObject({ order: z.uuid() });

function definitions(run: (input: Command) => ReturnType<typeof commerce>) {
  async function current() {
    const { cart, items, total, eta, orders } = await run({ action: "view" });
    if (!cart) throw Error("Missing cart");
    return { ...cart, items, total, eta, latestOrder: orders?.[0]?.id,
      repeatOrder: orders?.find(o => o.status !== "CANCELLED")?.id ?? orders?.[0]?.id };
  }
  function tool<T extends z.ZodObject>(
    name: string,
    description: string,
    input: T,
    output: z.ZodObject,
    invoke: (args: z.infer<T>) => Promise<unknown>,
  ) {
    const schema = (s: z.ZodObject) => z.toJSONSchema(s, { io: "input", reused: "inline" });
    return {
      spec: {
        name,
        // Search can clear limits and preview can invalidate prior consent.
        annotations: ["get_menu", "view_cart", "track_order"].includes(name)
          ? { readOnlyHint: true }
          : { readOnlyHint: false, destructiveHint: true },
        description:
          description +
          " Prices are INR, times in minutes. On refusal show message and respect reason (e.g. diet).",
        inputSchema: schema(input),
        outputSchema: { type: "object", anyOf: [schema(output), schema(failure)] },
      } as Tool,
      async call(args: unknown) {
        const parsed = input.safeParse(args);
        if (!parsed.success)
          throw new Refusal("invalid", "Check the required fields and values. Overrides are not allowed.");
        return output.parse(await invoke(parsed.data));
      },
    };
  }
  return [
    tool(
      "search_restaurants",
      "Find open restaurants and eligible single dishes by city (defaults to profile), cuisine, text or dish ID, spice 0–5 and rating 0–5. maxPrice and maxEta filter this search only. Supply constraints for stated cart limits (inclusive spend and minutes, null clears only on explicit user change), diet and allergens (additive). Constraints persist across clients and orders. Omit to retain.",
      filters
        .omit({ open: true })
        .extend({ constraints: constraints.optional(), version: z.int().nonnegative().optional() }),
      menu,
      async ({ constraints, version, ...filters }) => {
        if (constraints)
          await run({ action: "restrict", version: version ?? (await current()).version, ...constraints });
        return run({ action: "search", filters: { ...filters, open: true }, eligible: true });
      },
    ),
    tool(
      "get_menu",
      "Read a restaurant by ID (e.g. R001). Includes restricted dishes for inspection. is_open indicates availability. Check dietary flags before adding.",
      z.strictObject({ restaurant: filters.shape.restaurant.unwrap() }),
      menu,
      async (filters) => {
        const result = await run({ action: "search", filters });
        if (!result.menu?.length) throw new Refusal("missing", "Restaurant not found.");
        return result;
      },
    ),
    tool(
      "view_cart",
      "Read the cart, version, restrictions and recent order IDs. Optional candidate returns a separate quote at current prices after validating the proposed whole basket. No cart edit or checkout consent.",
      z.strictObject({ candidate: z.array(basketLine).min(1).max(100).optional() }),
      cart,
      async ({ candidate }) => {
        const before = await current();
        if (!candidate) return before;
        const { quote } = await run({ action: "quote", version: before.version, lines: candidate });
        return { ...before, quote };
      },
    ),
    tool(
      "add_to_cart",
      "Edit one dish by id (e.g. D0001). Default add increments by quantity (default 1). set replaces quantity, set 0 removes. With add, replace swaps out an existing dish ID in equal quantity. Supply the last seen version. Alternatively send only version and replacement (complete quoted lines with unit prices) to replace the whole cart atomically after explicit permission.",
      edit.partial().extend({
        replacement: z.array(pricedLine).min(1).max(100).optional(),
        quantity: edit.shape.quantity.optional(),
        operation: z.enum(["add", "set"]).optional(),
        replace: edit.shape.id.optional(),
        version: z.int().nonnegative().optional(),
      }),
      cart,
      async (args) => {
        const { id, operation = "add", version, replace, replacement } = args;
        let { quantity = 1 } = args;
        const before = await current();
        if (replacement) {
          if (version === undefined || Object.keys(args).length !== 2)
            throw new Refusal("invalid", "Supply only replacement and version.");
          const { summary, version: next } = await run({ action: "replace", version, lines: replacement });
          return { ...summary, version: next, rules: before.rules };
        }
        if (!id) throw new Refusal("invalid", "Supply a dish ID.");
        const changes = [];
        if (replace) {
          const source = before.items.find((i) => i.id === replace);
          if (operation !== "add" || replace === id || !source || quantity > source.quantity)
            throw new Refusal("swap", "Check the dish and quantity to replace.");
          changes.push({ id: replace, quantity: source.quantity - quantity });
        }
        if (operation === "add") {
          if (!quantity) throw new Refusal("quantity", "Add at least one or use set to remove.");
          quantity += before.items.find((i) => i.id === id)?.quantity ?? 0;
        }
        const { summary, version: next } = await run({
          action: "edit",
          version: version ?? before.version,
          changes: [...changes, { id, quantity }],
        });
        return { ...summary, version: next, rules: before.rules };
      },
    ),
    tool(
      "preview_order",
      "Review the current cart. Show summary including warnings, delivery and total. Ask for explicit consent. Replaces previous confirmation and expires in ten minutes. To dismiss a preview send its ID as decline.",
      z.strictObject({ decline: z.uuid().optional(), version: z.int().nonnegative().optional() }),
      receipt.partial().extend({ declined: z.boolean().optional() }),
      async ({ decline, version }) => {
        if (decline) return run({ action: "decline", confirmation: decline });
        const result = await run({ action: "preview", version: version ?? (await current()).version });
        return { ...result, expires: result.expires?.toISOString() };
      },
    ),
    tool(
      "place_order",
      "Only after explicit consent send preview confirmation, accept true and warnings true only if acknowledged (false otherwise). Above INR 2000 a challenge means no order yet. Ask again separately before repeating with challenge. Retry same confirmation safely.",
      placement,
      z.object({
        order: order.shape.order.optional(),
        challenge: z.uuid().optional(),
        message: z.string().optional(),
      }),
      async (args) => {
        const result = await run({ action: "place", ...args });
        return result.challenge
          ? {
              challenge: result.challenge,
              message: "No order placed. Please confirm this high-value order a second time.",
            }
          : result;
      },
    ),
    tool(
      "track_order",
      "Read an owned order by order UUID from placement and show its current status.",
      orderId,
      order,
      (args) => run({ action: "track", ...args }),
    ),
    tool(
      "cancel_order",
      "Cancel an owned order by UUID on user request while PLACED or ACCEPTED. Preparation is too late.",
      orderId,
      order,
      (args) => run({ action: "cancel", ...args }),
    ),
  ];
}

export function toolSpecs() {
  return definitions(() => { throw Error("Documentation cannot execute tools"); }).map(t => t.spec);
}

export function orderingServer(sql: Sql, owner: string) {
  const server = new Server({ name: "twiggy", version: "1.0.0" }, { capabilities: { tools: {} } });
  const tools = definitions(input => commerce(sql, owner, input));
  server.setRequestHandler("tools/list", () => ({ tools: tools.map((t) => t.spec) }));
  server.setRequestHandler("tools/call", async ({ params }) => {
    try {
      const tool = tools.find((t) => t.spec.name === params.name);
      if (!tool) throw new Refusal("unknown", "Select a listed Twiggy tool.");
      const result = await tool.call(params.arguments ?? {});
      return { structuredContent: result, content: [{ type: "text", text: JSON.stringify(result) }] };
    } catch (error) {
      const result =
        error instanceof Refusal
          ? failure.parse(error)
          : { reason: "unavailable", message: "Refresh your cart and check recent orders before retrying." };
      return {
        isError: true,
        structuredContent: result,
        content: [{ type: "text", text: JSON.stringify(result) }],
      };
    }
  });
  return server;
}

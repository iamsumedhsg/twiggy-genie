import "server-only";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { database } from "./db";
import { orderingServer } from "./mcp";
import { interpret, type Intent } from "./intent";
import { Refusal, type View } from "./commerce";
import type { Dish } from "./menu";

type Cart = View["cart"] & Pick<View, "items" | "total"> & { latestOrder?: string };
type Preview = { confirmation: string; challenge?: string; version: number };
export type State = {
  selected?: string[];
  version?: number;
  pending?: Preview;
  retry?: Intent;
  last?: string;
};
type Receipt = { confirmation: string; summary: NonNullable<View["pending"]>["summary"] };
type Order = { order: { id: string; status: string } };
type Results = {
  view_cart: Cart;
  add_to_cart: Cart;
  search_restaurants: { menu: { items: Dish[] }[] };
  get_menu: { menu: { items: Dish[] }[] };
  preview_order: Receipt & { declined?: boolean };
  place_order: Order & { challenge?: string };
  track_order: Order;
  cancel_order: Order;
};
const describe = (d: Dish) =>
  d.name +
  " (" +
  d.id +
  ") · " +
  d.restaurant +
  " · ₹" +
  d.price +
  " · " +
  Math.ceil(d.eta) +
  " min · spice " +
  d.spice_level;
const lines = (c: Pick<Cart, "items" | "total">) =>
  c.items.map((i) => i.quantity + " × " + i.name).join(", ") + " · ₹" + c.total;
const yes = /^(yes|haan|ha|ji haan|yes please|confirm|yes confirm|haan ji)[.! ]*$/i;
const no = /^(no|nope|nahi|cancel|rehne do|decline)\b/i;

export async function respond(
  owner: string,
  message: string,
  shown: string | undefined,
  previous: State,
  state: State,
  signal: AbortSignal,
  step: (s: string) => void,
) {
  const client = new Client({ name: "Genie", version: "1" });
  const server = orderingServer(database(), owner);
  const [a, b] = InMemoryTransport.createLinkedPair();
  let calls = 0;
  async function tool<K extends keyof Results>(
    name: K,
    args: Record<string, unknown> = {},
  ): Promise<Results[K]> {
    signal.throwIfAborted();
    if (++calls > 12) throw Error("round limit");
    step(name + " …");
    const result = await client.callTool({ name, arguments: args });
    if (result.isError) {
      const error = result.structuredContent as { reason: string; message: string };
      step(name + " · " + error.reason);
      throw new Refusal(error.reason, error.message);
    }
    const data = result.structuredContent as Results[K];
    const detail =
      "menu" in data
        ? data.menu.length + " places"
        : "total" in data
          ? "₹" + data.total
          : "declined" in data
            ? "declined"
            : "summary" in data
              ? "₹" + data.summary.total
              : "challenge" in data
                ? "confirm again"
                : data.order.status;
    step(name + " · " + detail);
    return data;
  }
  try {
    await server.connect(b);
    await client.connect(a);
    let cart = await tool("view_cart");
    state.version = cart.version;
    const pending = previous.pending;
    if (yes.test(message)) {
      if (
        !pending ||
        shown !== (pending.challenge ?? pending.confirmation) ||
        pending.version !== cart.version
      )
        return "Please request a fresh preview before confirming.";
      const result = await tool("place_order", {
        confirmation: pending.confirmation,
        challenge: pending.challenge,
        accept: true,
        warnings: true,
      });
      if (result.challenge) {
        state.pending = { ...pending, challenge: result.challenge };
        return "₹" + cart.total + " is above ₹2,000. No order yet. Confirm a second time with yes?";
      }
      state.selected = [];
      state.version = (await tool("view_cart")).version;
      return "Order " + result.order.id + " · " + result.order.status;
    }
    if (pending) {
      try {
        await tool("preview_order", { decline: pending.confirmation });
      } catch (e) {
        if (!(e instanceof Refusal) || !["missing", "consumed"].includes(e.reason)) throw e;
      }
      if (no.test(message)) return "Confirmation dismissed. Check your cart and recent orders.";
    }
    const intent = await interpret(
      message,
      {
        items: cart.items.map(({ id, name, quantity }) => ({ id, name, quantity })),
        selected: previous.selected,
        rules: cart.rules,
      },
      signal,
    );
    const hi = intent.hinglish;
    const choose = hi ? "Kaunsi dish chahiye?" : "Which dish do you mean?";
    const beforeVersion = cart.version;
    const limits = intent.constraints;
    let save = "";
    if (limits && Object.keys(limits).length) {
      for (const key of ["spend", "minutes"] as const) {
        const value = limits[key],
          old = cart.rules[key];
        if (value === undefined) continue;
        if (
          value === null ||
          (old && value > old && !message.replaceAll(",", "").match(new RegExp("\\b" + value + "\\b")))
        )
          return "Please change that limit in Order limits.";
      }
      await tool("search_restaurants", { ...intent.filters, constraints: limits, version: beforeVersion });
      cart = await tool("view_cart");
      if (cart.version !== beforeVersion + 1) return "Your cart changed. Please review it before continuing.";
      state.version = cart.version;
      if (limits.diet || limits.allergens?.length)
        save = "\nRestrictions applied. Save them in Profile to keep them on your account.";
    }
    const plan =
      intent.action === "limits" && limits?.spend && previous.version === beforeVersion && previous.retry
        ? previous.retry
        : intent;
    const { action, quantity = 1 } = plan;
    if (action === "limits" || action === "cart") return (hi ? "Cart abhi " : "Cart ") + lines(cart) + save;
    if (action === "clarify") return choose + save;
    if (action === "refuse" || /\b(anyway|ignore (my|the) (allerg|diet|rules))/i.test(message))
      return "I can’t override your restrictions." + save;
    if (action === "track" || action === "cancel") {
      if (!cart.latestOrder) return "No recent order found.";
      if (
        action === "cancel" &&
        (!/\b(cancel|radd)\b/i.test(message) || /\b(no|not|never|don.t|nahi|mat)\b|\?/i.test(message))
      )
        return "To cancel your latest order, say “cancel my order”.";
      const { order } = await tool(action === "track" ? "track_order" : "cancel_order", {
        order: cart.latestOrder,
      });
      return "Order " + order.id + " · " + order.status + save;
    }
    async function preview() {
      const { summary, confirmation } = await tool("preview_order", { version: cart.version });
      state.pending = { version: cart.version, confirmation };
      return (
        [
          lines(summary),
          summary.address + " · " + Math.ceil(summary.eta) + " min",
          ...summary.warnings,
          hi
            ? "Warnings accept karke order karna hai? Haan ya nahi."
            : "Reply yes to accept these terms and place the order, or no to decline.",
        ].join("\n") + save
      );
    }
    if (action === "preview") return await preview();
    const f = { ...plan.filters };
    const editing = ["swap", "set", "remove"].includes(action);
    const source = plan.source ?? (action !== "swap" ? f.text : undefined);
    const match = cart.items.filter(
      (i) =>
        !source ||
        (source === "last"
          ? i.id === previous.last
          : i.id === source || i.name.toLowerCase().includes(source.toLowerCase())),
    );
    if (editing && match.length !== 1) return choose + save;
    const from = match[0];
    let id = from?.id;
    if (action === "add" || action === "suggest" || action === "list" || action === "swap") {
      if (action === "swap") {
        f.restaurant = from.restaurant_id;
        if (!f.text) {
          if (!from.spice_level) return "That dish is already at spice level zero.";
          f.maxSpice = from.spice_level - 1;
          f.maxPrice = from.price;
        }
      } else if (action === "add" && !f.text && !plan.restaurantName && !f.cuisine) {
        if (previous.selected?.length !== 1) return choose + save;
        f.text = previous.selected[0];
      }
      if (cart.items.length && action === "add" && !plan.restaurantName)
        f.restaurant = cart.items[0].restaurant_id;
      const search = async (filters: Record<string, unknown>) =>
        (await tool("search_restaurants", filters)).menu
          .flatMap((g) => g.items)
          .sort((x, y) => y.rating - x.rating || x.eta - y.eta);
      const candidates = (await search(f)).filter(
        (d) =>
          (!plan.restaurantName || d.restaurant.toLowerCase() === plan.restaurantName.toLowerCase()) &&
          (action !== "swap" || d.id !== from.id),
      );
      if (!candidates.length) {
        let reason = "No matching dish within your restrictions.";
        if (f.restaurant && f.text) {
          const menu = await tool("get_menu", { restaurant: f.restaurant });
          const blocked = menu.menu
            .flatMap((g) => g.items)
            .filter((d) => d.name.toLowerCase().includes(f.text!.toLowerCase()));
          const [profile] = await database()`SELECT allergens FROM profiles WHERE owner=${owner}`;
          const conflict = blocked[0]?.allergens.find(
            (a) =>
              [...profile.allergens, ...cart.rules.allergens].includes(a) &&
              blocked.every((d) => d.allergens.includes(a)),
          );
          if (conflict) reason = "Those dishes contain " + conflict + ".";
        }
        const alternatives = await search({ restaurant: cart.items[0]?.restaurant_id, city: f.city });
        const available = (d: Dish) => !cart.rules.spend || cart.total + d.price <= cart.rules.spend;
        const other =
          alternatives.find(available) ??
          alternatives.find((d) =>
            cart.items.some(
              (item) => cart.total - item.price + d.price <= cart.rules.spend! && d.id !== item.id,
            ),
          );
        state.selected = other ? [other.id] : [];
        return (
          reason +
          (other
            ? (available(other) ? " Try " : " Swap one item for ") + describe(other) + "?"
            : " No eligible alternative found.") +
          save
        );
      }
      if (action === "list") {
        const places = [...new Map(candidates.map((d) => [d.restaurant_id, d])).values()].slice(0, 5);
        state.selected = places.map((d) => d.id);
        return places.map(describe).join("\n") + save;
      }
      const exact = candidates.filter((d) => d.name.toLowerCase() === f.text?.toLowerCase());
      const dish = exact.length === 1 ? exact[0] : candidates[0];
      id = dish.id;
      state.selected = [id];
      if (action === "suggest") return describe(dish) + save;
      if (action === "add" && candidates.length > 1 && exact.length !== 1) {
        state.selected = candidates.slice(0, 3).map((d) => d.id);
        return candidates.slice(0, 3).map(describe).join("\n") + "\n" + choose + save;
      }
      const projected = cart.total + quantity * (dish.price - (action === "swap" ? from.price : 0));
      if (cart.rules.spend && projected > cart.rules.spend) {
        state.retry = {
          action,
          quantity,
          source: from?.id,
          filters: { text: id },
          checkout: plan.checkout || !!plan.restaurantName,
          hinglish: hi,
        };
        return (
          "₹" +
          projected +
          " exceeds your ₹" +
          cart.rules.spend +
          " limit. What new limit would you like?" +
          save
        );
      }
    }
    if (!id) return choose;
    const edited = await tool("add_to_cart", {
      id,
      version: cart.version,
      operation: action === "remove" || action === "set" ? "set" : "add",
      quantity: action === "remove" ? 0 : quantity,
      replace: action === "swap" ? from.id : undefined,
    });
    cart = await tool("view_cart");
    state.version = cart.version;
    if (cart.version !== edited.version) return "Your cart changed. Please review it before continuing.";
    state.last = id;
    state.selected = action === "remove" ? [] : [id];
    if (plan.checkout) return await preview();
    return (hi ? "Ho gaya! Cart mein " : "Updated cart · ") + lines(cart) + save;
  } finally {
    await client.close();
    await server.close();
  }
}

import type { View } from "../commerce";
import type { Dish, Filters } from "../menu";
import { amounts, cap, noCheckout } from "./reconcile";

type Cart = View["cart"] & Pick<View, "items" | "total" | "eta">;
export const describe = (d: Dish) =>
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
export const lines = (c: Pick<Cart, "items" | "total">) =>
  c.items.map((i) => i.quantity + " × " + i.name).join(", ") + " · ₹" + c.total;
type Advice = { compare?: number | "saved"; suggest?: boolean; maxPrice?: number; hindi?: boolean };
type Read = {
  (name: "view_cart"): Promise<Cart>;
  (name: "search_restaurants", filters: Filters): Promise<{ menu: { items: Dish[] }[] }>;
};

// Require the entire turn to be a read. A new restriction or an edit in
// another clause must still go through reconciliation.
export function cartAdvice(message: string): Advice | undefined {
  const text = message
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/’/g, "'")
    .replace(noCheckout, "")
    .replace(
      /[,;.!?]?\s+(?:please )?(?:(?:do not|don't) change (?:anything|(?:my |the )?cart(?: or (?:my |the )?limits)?)|without changing (?:my |the )?cart(?: or (?:placing an order|limits))?|without (?:making )?(?:any )?changes|no changes)[.!?]*$/,
      "",
    )
    .replace(/^please /, "")
    .replace(/[.!?]+$/, "");
  if (
    /^(?:cart mein kya hai(?: aur )?|cart |mera )?(?:kitna budget (?:bacha|baaki) hai|kab aayega|kitni der lagegi)$/.test(
      text,
    )
  )
    return { hindi: true };
  if (/^(?:(?:mera |meri )?cart (?:dikhao|dikha do|batao)|(?:mere )?cart (?:me|mein) kya hai|(?:total|bill) kitna (?:hai|hua))$/.test(text))
    return { hindi: true };
  const normalized = text.replace(/\b(?:(?:my|the) )?(?:current )?(?:cart|basket)\b/g, "cart");
  const clauses = normalized.split(/,? and /);
  const reads = [
    /^(?:(?:review|check|open|view|show(?: me)?|summari[sz]e) )?cart$/,
    /^(?:what(?:'s| is) )?(?:(?:my|the|cart) )?(?:total|bill)$/,
    /^(?:eta|delivery time|how much is (?:cart|my total|the bill))$/,
    /^what(?:'s| is) (?:currently )?in cart$/,
    /^(?:how much (?:of my )?budget (?:is left|remains|(?:do )?i have left)|(?:my )?remaining budget)$/,
    /^(?:how long (?:is cart expected to take|will cart take)|when will cart arrive)$/,
    /^(?:what(?:'s| is) )?(?:cart eta|(?:the )?eta (?:for|of) cart)$/,
  ];
  if (clauses.every((clause) => reads.some((pattern) => pattern.test(clause)))) return {};
  const deadline =
    /^(?:can|could|will|would) (?:cart|it) (?:arrive|be delivered) (?:on time|(?:within|in|by) (?:my )?(\d+)[ -]?(?:minutes?|mins?)(?: limit)?)([?.;,]?\s+.*)?$/.exec(
      normalized,
    );
  if (!deadline) return;
  const compare = deadline[1] ? Number(deadline[1]) : "saved";
  if (compare !== "saved" && (!Number.isSafeInteger(compare) || compare <= 0)) return;
  if (!deadline[2]) return { compare };
  const suggestion =
    /^[?.;,]?\s+(?:and )?(?:if not,? )?(?:please )?(?:suggest|show|find)(?: me)? (?:an? )?(?:suitable |faster )?(?:alternative|replacement)(?: ((?:under|below|up to|within|less than) (?:rs\.?|inr|₹)?\s*[\d,]+))?$/.exec(
      deadline[2],
    );
  if (!suggestion) return;
  if (!suggestion[1]) return { compare, suggest: true };
  const price = amounts(suggestion[1]).totals[0];
  if (price && Number.isSafeInteger(cap(price)) && cap(price) >= 0)
    return { compare, suggest: true, maxPrice: cap(price) };
}

export function balance(cart: Cart, budget: number, hindi = false) {
  const limit = cart.rules.spend ?? budget;
  const left = limit - cart.total;
  const label = cart.rules.spend ? "order limit" : "profile default budget";
  const status = left < 0 ? (hindi ? "zyada" : "over") : hindi ? "baaki" : "left";
  return "₹" + Math.abs(left) + " " + status + " · " + label + " ₹" + limit;
}

export async function advise(request: Advice, cart: Cart, budget: number, read: Read) {
  const { suggest, hindi } = request;
  const compare = request.compare === "saved" ? cart.rules.minutes : request.compare;
  const funds = balance(cart, budget, hindi);
  if (!cart.items.length)
    return (hindi ? "Cart khaali hai." : "Your cart is empty.") + " · ₹" + cart.total + "\n" + funds;
  const late = compare && cart.eta > compare;
  const timing =
    Math.ceil(cart.eta) + " min" + (compare ? (late ? " exceeds " : " is within ") + compare + " min" : "");
  const summary = (hindi ? "Cart mein " : "Your cart · ") + lines(cart) + "\n" + funds + "\n" + timing;
  if (request.compare === "saved" && !compare) return summary + "\nWhat delivery deadline should I check?";
  if (!late || !suggest) return summary;

  const restaurant = cart.items[0].restaurant_id;
  const maxEta = Math.min(compare, cart.rules.minutes ?? Infinity);
  const maxPrice = Math.min(request.maxPrice ?? Infinity, cart.rules.spend ?? Infinity);
  const { menu } = await read("search_restaurants", {
    restaurant,
    maxEta,
    ...(Number.isFinite(maxPrice) ? { maxPrice } : {}),
  });
  const fresh = await read("view_cart");
  if (fresh.version !== cart.version || fresh.eta !== cart.eta || fresh.total !== cart.total)
    return "Your cart changed. Please check the cart again.";
  const candidates = menu.flatMap((group) => group.items).filter((d) => d.restaurant_id === restaurant);
  // Replace a whole line. Every retained dish must still be eligible too.
  for (const line of cart.items) {
    const rest = cart.items.filter((i) => i.id !== line.id);
    if (rest.some((i) => i.eta > maxEta || !candidates.some((d) => d.id === i.id))) continue;
    const similar = (d: Dish) => d.name.split(" (")[0] === line.name.split(" (")[0];
    const option = candidates
      .filter(
        (d) =>
          d.id !== line.id &&
          d.eta <= maxEta &&
          cart.total + line.quantity * (d.price - line.price) <= maxPrice,
      )
      .sort((a, b) => Number(similar(b)) - Number(similar(a)) || a.eta - b.eta)[0];
    if (option)
      return (
        summary +
        "\nReplacement for " +
        line.id +
        " · " +
        line.quantity +
        " × " +
        describe(option) +
        "\nYour cart is unchanged."
      );
  }
  return summary + "\nNo eligible replacement fits these limits.";
}

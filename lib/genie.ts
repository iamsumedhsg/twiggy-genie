import { sharedContext } from "./agents/casual";
import { randomUUID } from "node:crypto";
import type { basketRequest } from "./agents/basket-request";
import { addGroup, fitsGroup, groupPlan } from "./agents/group";
import { interruption } from "./agents/provider-error";
import "server-only";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { database } from "./db";
import { basketCard, menuCard, type ChatCard } from "./agents/cards";
import { orderingServer } from "./mcp";
import { interpret, recommend } from "./intent";
import { family, invitation, nextRecommendation, shortlist } from "./agents/recommendations";
import type { compoundRequest } from "./agents/compound";
import { checkoutLanguage, namedQuantity, simpleSearch } from "./agents/dialogue";
import { optionRequest, relativeQuantity, requestedCount } from "./agents/followups";
import { Refusal, type View } from "./commerce";
import type { Dish } from "./menu";

import type { State } from "./agents/state";
import {
  canonicalDish,
  choice,
  destination,
  matchesLocation,
  suggestCentre,
  orderDish,
  type Exchange,
} from "./agents/receipt";
import { isDeepStrictEqual } from "node:util";
import { compact } from "./agents/contracts";
import { cap, display, noCheckout, reconcile } from "./agents/reconcile";
import { advise, balance, cartAdvice, describe, lines } from "./agents/advice";
import { filters } from "./menu";
import dishes from "../twiggy_genie_v1/dishes.json";
import restaurants from "../twiggy_genie_v1/restaurants.json";
type Basket = Pick<View, "items" | "total" | "eta">;
type Cart = View["cart"] & Basket & { latestOrder?: string; repeatOrder?: string; quote?: Basket };
type Receipt = { confirmation: string; summary: NonNullable<View["pending"]>["summary"] };
type Order = { order: { id: string; status: string } };
type Results = {
  view_cart: Cart;
  add_to_cart: Cart;
  search_restaurants: { menu: { items: Dish[] }[] };
  get_menu: { menu: { items: Dish[] }[] };
  preview_order: Receipt & { declined?: boolean };
  place_order: Order & { challenge?: string };
  track_order: Order & { order: { items: View["items"] } };
  cancel_order: Order;
};
const parseCount = (count: string) =>
  Number(count) ||
  ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"].indexOf(count);
export const yes = /^(yes|haan|ha|ji haan|yes please|confirm|yes confirm|haan ji)[.! ]*$/i;
export const no = /^(no|nope|nahi|cancel|rehne do|decline)(,? rehne do)?[.! ]*$/i;

// The seed is a vocabulary and routing hint only. Eligible search hides
// restricted dishes, so verify the ID and labels against the live menu.
const venues = new Map(restaurants.map(({ id, name }) => [id, name.toLowerCase()]));
const labels = new Map(
  dishes.map(({ id, name, restaurant_id }) => [id, { name: name.toLowerCase(), restaurant: restaurant_id }]),
);
const catalogueNames = new Set(dishes.flatMap(({name}) => [name.toLowerCase(), family(name).toLowerCase()]));
export const quantityRequest = (message: string) => namedQuantity(message, catalogueNames);
function explicitAdd(message: string) {
  const request = message.replace(noCheckout, "").replace(/\((D\d{4})\)/i, "$1");
  const match =
    /^(?:(?:my allergy is|i am allergic to) [a-z _-]+[.,]\s*)?(?:please )?add (?:([a-z ()&'-]+) )?(D\d{4})(?: from ([a-z &'-]+ \d{1,3}))?(?: to (?:my |the )?cart)?[.!]*$/i.exec(
      request,
    );
  if (!match) return;
  const [, name, code, venue] = match;
  const id = code.toUpperCase();
  const label = labels.get(id);
  const matches =
    !!label &&
    (!name || name.toLowerCase() === label.name) &&
    (!venue || venue.toLowerCase() === venues.get(label.restaurant));
  const plain = matches && /^(?:please )?add /i.test(request);
  return { id, name, venue, plain, matches, restaurant: label?.restaurant };
}

export async function respond(
  owner: string,
  message: string,
  shown: string | undefined,
  previous: State,
  state: State,
  signal: AbortSignal,
  step: (s: string) => void,
  history: Exchange[],
  present: (card: ChatCard) => void,
  discoveryOnly: boolean,
  alternatives = false,
  basket?: ReturnType<typeof basketRequest>,
  compound?: ReturnType<typeof compoundRequest>,
) {
  const client = new Client({ name: "Genie", version: "1" });
  const server = orderingServer(database(), owner);
  const [transport, b] = InMemoryTransport.createLinkedPair();
  let calls = 0;
  async function tool<K extends keyof Results>(
    name: K,
    args: Record<string, unknown> = {},
  ): Promise<Results[K]> {
    // A disconnected client may still need a verified tightening and a state refresh.
    if (name !== "view_cart" && !(name === "search_restaurants" && args.constraints)) signal.throwIfAborted();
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
    await client.connect(transport);
    let cart = await tool("view_cart");
    state.version = cart.version;
    if (previous.version !== cart.version) {
      delete state.selected;
      delete state.last;
    }
    if (state.draft?.version !== cart.version) delete state.draft;
    // Only the direct reply to the suggestion can accept a corrected city.
    if (state.draft?.suggestedCentre) state.draft = { ...state.draft, suggestedCentre: undefined };
    if (state.draft?.stage === "preview") state.draft = { ...state.draft, stage: "cart" };
    if (previous.price && cap(previous.price) === cart.rules.spend) state.price = previous.price;
    const pending = previous.pending;
    const proposal = previous.proposal;
    if (proposal && (yes.test(message) || (proposal.portions && addGroup.test(message)))) {
      if (shown !== proposal.token || cart.version !== proposal.version)
        return "Cart or proposal changed. Request the basket again.";
      if (proposal.portions) {
        if (cart.items.length && addGroup.test(message))
          return "That would replace your current cart. Request the group basket again to review the replacement.";
        const candidate = proposal.lines.map(({id, quantity}) => ({id, quantity}));
        const current = await tool("view_cart", { candidate });
        if (!current.quote || current.version !== cart.version || !fitsGroup(current.quote.items, proposal.portions))
          return "The group basket changed. Request a new plan.";
      }
      return await replaceBasket(proposal.lines);
    }
    const optionsRequest = optionRequest(message);
    const searchOnly = compound?.kind === "search" || !!optionsRequest || discoveryOnly || !!state.hint || (!pending && previous.offeredSearch && yes.test(message));
    if (yes.test(message) && !searchOnly) {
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
      delete state.draft;
      state.version = (await tool("view_cart")).version;
      present({ kind: "order", id: result.order.id, status: result.order.status, note: "" });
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
    if (no.test(message)) return "No changes made.";
    if (basket) {
      const hi = basket.language === "Hinglish";
      if (state.question) return "Please clarify your restriction before changing the cart.";
      let original: View["items"] = [];
      let candidate: { id: string; quantity: number }[];
      let plan: ReturnType<typeof groupPlan> | undefined;
      if (basket.target === "group") {
        const { group, budget } = basket;
        const requested = group.price && cap(group.price);
        if (requested !== undefined && (!Number.isSafeInteger(requested) || requested < 1))
          return "What positive total budget should I use?";
        const tighten = requested !== undefined && (!cart.rules.spend || requested < cart.rules.spend);
        const {menu} = await tool("search_restaurants", tighten
          ? { constraints: { spend: requested }, version: cart.version } : {});
        if (tighten) {
          const version = cart.version;
          cart = await tool("view_cart");
          if (cart.version !== version + 1 || cart.rules.spend !== requested)
            return "Cart changed. Request the basket again.";
          state.version = cart.version;
          state.price = group.price;
        }
        delete state.draft;
        delete state.recommendation;
        delete state.last;
        state.selected = [];
        state.people = group.people;
        if (group.parts.reduce((n, part) => n + part.count, 0) !== group.people)
          return "The dietary counts exceed the group size. How many people are in each group?";
        const limit = cart.rules.spend ?? budget;
        plan = groupPlan(menu, group, limit);
        if (!plan.candidate) return Number.isFinite(plan.cheapest)
          ? "The cheapest matching basket costs ₹" + plan.cheapest + ". Would you like to change the ₹" + limit + " budget?"
          : "No single open restaurant fits the whole group within your restrictions. Would you like to try another meal?";
        candidate = plan.candidate;
      } else if (basket.target === "repeat") {
        const order = basket.order ?? cart.repeatOrder;
        if (!order) return hi ? "Koi purana order nahi mila." : "There’s no previous order to repeat.";
        original = (await tool("track_order", { order })).order.items;
        candidate = original.map(({ id, quantity }) => ({ id, quantity }));
      } else {
        if (!basket.id) return "Which dish ID should replace your cart?";
        candidate = [{ id: basket.id, quantity: basket.quantity ?? 1 }];
      }
      const quoted = await tool("view_cart", { candidate });
      if (!quoted.quote || quoted.version !== cart.version) return "Cart changed. Request the basket again.";
      const quote = quoted.quote;
      if (plan && (!plan.portions || plan.total !== quote.total || !fitsGroup(quote.items, plan.portions)))
        return "The group basket changed. Request a new plan.";
      const replacement = quote.items.map(({ id, quantity, price }) => ({ id, quantity, price }));
      const changes = quote.items.flatMap(item => {
        const old = original.find(line => line.id === item.id);
        return old && old.price !== item.price ? [item.name + " · ₹" + old.price + " → ₹" + item.price + " each."] : [];
      });
      if (!plan && !cart.items.length && !changes.length) return await replaceBasket(replacement);
      state.proposal = { token: randomUUID(), version: cart.version, lines: replacement, portions: plan?.portions };
      const heading = plan ? (hi ? state.people + " logon ke liye" : "For " + state.people + " people")
        : (hi ? "Naya cart" : "Proposed cart");
      const title = heading + " · " + quote.items[0].restaurant;
      const question = cart.items.length
        ? (hi ? "Purana cart replace karna hai?" : "Replace everything in your current cart?")
        : (hi ? "Naye prices par cart mein daalun?" : "Fill your cart at these prices?");
      const approval = [...changes, question, hi ? "Haan se sirf cart badlega." : "Yes updates the cart only."].join(" ");
      const note = [...(plan?.notes ?? []), approval].join("\n");
      present({ kind: "cart", title, note, basket: basketCard(quote), proposal: cart.items.length ? "Replace cart" : "Fill cart" });
      return title + "\n" + lines(quote) + "\n" + note;
    }

    async function replaceBasket(replacement: NonNullable<State["proposal"]>["lines"]) {
      const updated = await tool("add_to_cart", { version: cart.version, replacement });
      state.version = updated.version;
      delete state.draft;
      delete state.recommendation;
      delete state.last;
      state.selected = updated.items.length === 1 ? [updated.items[0].id] : undefined;
      const hi = state.language === "Hinglish";
      const title = hi ? "Cart update ho gaya" : "Updated cart";
      const note = hi ? "Order ke liye naya preview maango." : "Request a fresh preview to order.";
      present({ kind: "cart", title, note, basket: basketCard(updated) });
      return title + "\n" + lines(updated) + "\n" + note;
    }
    // An unrelated request has already dismissed any earlier chat confirmation.
    const beforeVersion = cart.version;
    const [profile] = await database()<
      { address: string; city: string; diet: string; allergens: string[]; budget: number }[]
    >`SELECT address,city,diet,allergens,budget FROM profiles WHERE owner=${owner}`;
    const advice = cartAdvice(message);
    // Old sessions could classify "without changing" as a food exclusion.
    // Only retire a proven false positive. A truncated or mixed history is
    // insufficient evidence, and a Profile edit alone resolves nothing.
    if (state.question === "diet") {
      const recent = history.slice(-4);
      const start = recent.findLastIndex((turn) => turn.question !== "diet") + 1;
      const pendingDiet = recent.slice(start);
      if (
        (start > 0 || recent.length < 4) &&
        pendingDiet.length &&
        pendingDiet.every((turn) => cartAdvice(turn.user) || explicitAdd(turn.user)?.plain)
      )
        delete state.question;
    }
    if (advice) {
      const answer = await advise(advice, cart, profile.budget, tool);
      if (answer.includes(lines(cart)) && cart.items.length) {
        present({ kind: "cart", title: advice.hindi ? "Cart mein" : "Your cart",
          basket: basketCard(cart), note: answer.slice(answer.indexOf("\n") + 1) });
      }
      return answer;
    }
    const exactAdd = !searchOnly && explicitAdd(message);
    const namedItem = !searchOnly && quantityRequest(message);
    const draft = state.draft;
    let save = "";
    if (namedItem && /^(ek|do|teen)\s/i.test(message)) state.language = "Hinglish";
    const hindi = state.language === "Hindi";
    const hi = state.language === "Hinglish";
    const formal = state.tone === "formal";
    const choose = hindi ? "कौन सा विकल्प चाहिए?" : hi ? "Kaunsi dish chahiye?" : "Which dish do you mean?";
    // Only a literal, unambiguous reference can bypass the planner.
    const delta = relativeQuantity(message);
    const comparison = optionsRequest?.comparison;
    const ids = state.selected?.length ? state.selected : cart.items.map(item => item.id);
    if ((delta || comparison) && previous.version !== undefined && previous.version !== beforeVersion)
      return "Your cart changed. Which dish do you mean?";
    if (comparison && ids.length !== 1) return choose;
    if (compound && compound.kind !== "search") {
      if (state.question) return "Please clarify your pending restriction first.";
      if (compound.kind === "add") return await editCart(compound.id, "add", 1, false);
      if (previous.version !== beforeVersion || ids.length !== 1 || draft?.stage === "choose" ||
          draft?.stage === "address" || !cart.items.some(item => item.id === ids[0])) return choose;
      return await editCart(ids[0], "set", 2, false, draft?.destination);
    }
    if (delta && !state.question) {
      if (ids.length !== 1 || draft?.stage === "choose" || draft?.stage === "address") return choose;
      const line = cart.items.find(item => item.id === ids[0]);
      if (!line) return choose;
      const next = line.quantity + delta;
      if (next < 0 || next > 1000) return "The cart has " + line.quantity + " of " + line.name + ". What quantity would you like?";
      return await editCart(line.id, next ? "set" : "remove", next, false, draft?.destination);
    }
    const reference = /^(?:add )?(woh wala|wo wala|वो वाला|pehla|dusra|doosra|teesra|first|second|third|fourth|fifth)(?: wala)?(?: add kar do)?[.!]*$/i.exec(message);
    const double = /^(?:do kar do|दो कर दो)[.!]*$/i.test(message);
    if (!state.question && !searchOnly && (double || reference) && !draft?.checkout && draft?.stage !== "choose") {
      if (previous.version !== beforeVersion) return choose;
      const ids = state.selected ?? [];
      const index = [["pehla","first"],["dusra","doosra","second"],["teesra","third"],["fourth"],["fifth"]]
        .findIndex(group => group.includes(reference?.[1].toLowerCase() ?? ""));
      const id = index >= 0 ? ids[index] : ids.length === 1 ? ids[0] : undefined;
      if (!id) return choose;
      if (double && cart.items.some(item => item.id === id)) return await editCart(id, "set", 2, false);
      if (!previous.recommendation?.shown || !ids.includes(id) || draft?.stage !== "search") return choose;
      return await editCart(id, "add", double ? 2 : 1, false);
    }
    const selected = choice(message, draft);
    const context = () => ({
      ...sharedContext(history, previous, cart, cart.items, cart.total, profile),
      language: state.language, tone: state.tone, likes: state.likes, people: state.people, hint: state.hint,
    });
    const search = compound?.kind === "search" ? compound : undefined;
    const simple = search ? "options" : optionsRequest ? (optionsRequest.another ? "another" : "options")
      : searchOnly ? simpleSearch(message) : checkoutLanguage(message) ? "preview" : undefined;
    const result = await interpret(
      message,
      {
        ...context(),
        offeredSearch: previous.offeredSearch,
        dialogue: previous.dialogue,
        searchOnly: !!searchOnly,
        drink: previous.drink,
        receipt: {
          request: draft && { ...draft, destination: draft.destination ? "requested" : undefined },
          city: profile.city,
          diet: profile.diet,
          allergens: profile.allergens,
          rules: cart.rules,
          total: cart.total,
          eta: Math.ceil(cart.eta),
          items: cart.items.slice(0, 20).map(({ id, name, quantity, restaurant_id, price }) => ({
            id,
            name,
            quantity,
            restaurant_id,
            price,
          })),
        },
        selected: previous.version === cart.version ? previous.selected : [],
      },
      signal, simple,
    ).catch((error: unknown) => ({ action: undefined, extraction: undefined, error }));
    if ("error" in result && interruption(result.error)) {
      // A failed extraction cannot silently discard a restriction on the next edit.
      const {changes, question} = reconcile(message, cart.rules, undefined, true);
      state.question ??= question ?? (changes.diet || changes.allergens?.length ? "diet"
        : changes.spend ? "amount" : changes.minutes ? "time" : undefined);
      throw result.error;
    }
    const a = result.action;
    if (a && search) {
      Object.assign(a.filters, search.filters);
      a.hinglish = hi;
    }
    const failed = !a || (!simple && !result.extraction) || signal.aborted;
    // Ignore evidence found only inside the exact dish label. A separate
    // declaration still goes through both the model and the literal parser.
    if (exactAdd && exactAdd.matches && exactAdd.name && result.extraction) {
      const { name } = exactAdd;
      const outside = message.slice(0, message.search(/\badd /i));
      const keep = (evidence: string) => !name.includes(evidence) || outside.includes(evidence);
      result.extraction.allergens = result.extraction.allergens.filter((a) => keep(a.evidence));
      result.extraction.unresolved = result.extraction.unresolved.filter(keep);
    }
    const {
      changes: limits,
      budgetCommand,
      price,
      question,
      problem,
      perItem,
    } = reconcile(search?.query ?? message, cart.rules, result.extraction, failed);
    if (question && state.question !== "diet") state.question = question;

    const oldSpend = cart.rules.spend;
    if (Object.keys(limits).length) {
      const { diet, allergens, ...numeric } = limits;
      const expected = {
        ...cart.rules,
        ...numeric,
        diets: [...new Set([...cart.rules.diets, ...(diet ? [diet] : [])])],
        allergens: [...new Set([...cart.rules.allergens, ...(allergens ?? [])])],
      };
      await tool("search_restaurants", { constraints: limits, version: beforeVersion });
      cart = await tool("view_cart");
      if (cart.version !== beforeVersion + 1 || !isDeepStrictEqual(expected, cart.rules)) {
        delete state.price;
        return "Your cart changed. Please review it before continuing.";
      }
      state.version = cart.version;
      if (draft) draft.version = cart.version;
      if (price) state.price = price;
      if (diet || allergens?.length)
        save = "\nRestrictions applied. Save them in Profile to keep them on your account.";
      if (
        !question &&
        !problem &&
        !failed &&
        ((state.question === "diet" && (diet || allergens?.length)) ||
          (state.question === "amount" && price) ||
          (state.question === "time" && limits.minutes))
      )
        delete state.question;
    }
    const limit = state.price ? display(state.price) : "₹" + cart.rules.spend;
    if (limits.spend && limits.spend !== oldSpend) save += "\n" + (hindi ? "खर्च की सीमा " : hi ? "Kharch ki limit " : "Order limit ") + limit;
    if (perItem) save += "\n" + (hi ? "Har item " : "Per item ") + "≤ ₹" + perItem;
    if (limits.minutes) save += "\n" + cart.rules.minutes + " min";
    if (failed) {
      await tool("view_cart");
      return (
        ("error" in result && result.error instanceof Refusal
          ? result.error.message
          : "Genie was interrupted. Check your cart and try again.") + save
      );
    }
    if (problem) return problem + save;
    if (state.question)
      return (
        {
          diet: "I can’t verify that restriction. Which supported allergy or diet do you mean?",
          amount: "What exact order limit in rupees should I use?",
          time: "How many minutes should delivery take?",
        }[state.question] + save
      );
    const retry = previous.retry;
    const resume =
      !searchOnly &&
      retry &&
      !noCheckout.test(message) &&
      retry.owner === owner &&
      retry.version === beforeVersion &&
      a.action === "limits" &&
      limits.spend &&
      oldSpend &&
      limits.spend > oldSpend &&
      (budgetCommand ||
        /^(?:haan[, ]*|yes[, ]*)?(?:₹?\d[\d,]* tak(?: theek hai)?|up to ₹?[\d,]+)[.! ]*$/i.test(message));
    if (budgetCommand && !resume && !searchOnly) return balance(cart, profile.budget, hi);
    if (noCheckout.test(message) && !exactAdd && a.action !== "add") return choose + save;
    if (exactAdd) {
      const { id, name, venue, restaurant } = exactAdd;
      if (venue || name) {
        if (!restaurant) return "Which restaurant should I check for " + id + "?" + save;
        const { menu } = await tool("get_menu", { restaurant });
        const dish = menu.flatMap((g) => g.items).find((d) => d.id === id);
        if (
          !dish ||
          dish.city !== profile.city ||
          (name && dish.name.toLowerCase() !== name.toLowerCase()) ||
          (venue && dish.restaurant.toLowerCase() !== venue.toLowerCase())
        )
          return "The name or restaurant doesn’t match " + id + ". Which dish ID should I use?" + save;
        const conflict = dish.allergens.find(
          (item) => profile.allergens.includes(item) || cart.rules.allergens.includes(item),
        );
        if (conflict) return id + " " + dish.name + " contains " + conflict + "." + save;
      }
      // A literal add authorizes exactly one versioned edit, never a substitute or checkout.
      return await editCart(id, "add", 1, false);
    }
    if (namedItem) {
      if (previous.version !== undefined && previous.version !== beforeVersion)
        return hi ? "Cart badal gaya hai. Pehle check kar lo." : "Your cart changed. Please review it first.";
      const displayed = previous.dialogue?.expecting === "suggestion" ? state.selected?.filter(id => {
        const label = labels.get(id)?.name;
        return label && (label === namedItem.name || family(label) === namedItem.name);
      }) : undefined;
      const match = displayed?.length === 1 ? displayed[0] : undefined;
      if (match) return await editCart(match, "add", namedItem.quantity, false);
      a.action = "add";
      a.quantity = namedItem.quantity;
      a.restaurantName = null;
      a.requestPreview = false;
      a.another = false;
      a.destination = null;
      a.filters = { ...a.filters, text: namedItem.name };
    }
    const review = simple === "preview" || (
      /\b(preview|checkout|review|order|place|mangwao|mangao)\b/i.test(message) &&
      !/[?]|\b(not|no|mat|don['’]t)\b/i.test(message));
    const openSpicy = /\b(?:something|anything) spicy\b/i.test(message);
    if (alternatives) a.another = true;
    if (a.another && !state.hint && (!a.cravings.length || /^kuch aur[.!?]*$/i.test(message))) state.hint = previous.hint;
    if (state.hint && !(a.cravings.includes("drink") && /peene|pine|drink/i.test(message))) {
      a.cravings = ({cool: ["cold"], warm: ["warm"], gentle: ["light"], hungry: ["filling"], party: []} satisfies Record<NonNullable<State["hint"]>, typeof a.cravings>)[state.hint];
      a.restaurantName = null;
      a.destination = null;
    }
    if (searchOnly || a.another || (a.cravings.length && a.action === "clarify")) {
      a.action = "suggest";
      a.requestPreview = false;
    }
    if (!state.hint && previous.drink && a.action === "suggest" && (!a.filters.text || !message.toLowerCase().includes(a.filters.text.toLowerCase())) && !a.cravings.includes("drink"))
      a.cravings.push("drink");
    const milder = /\b(?:swap|replace)\b.*\b(?:less spicy|milder)\b/i.test(message);
    if (!searchOnly && /^(?:suggest |find |get me )?(?:something|anything)(?: nice| good| tasty)?[.!? ]*$/i.test(message))
      return "What dish or cuisine would you like?" + save;
    // Generic meals describe a search, not a literal dish called "dinner".
    // Strip only qualifiers that were independently applied as binding rules.
    let request = message.toLowerCase();
    if (limits.spend) request = request.replace(/\b(?:under|below|up to) ₹?\d+\b/g, "");
    if (limits.diet) request = request.replace(/\b(?:vegetarian|jain|eggetarian)\b/g, "");
    if (limits.allergens?.length)
      request = request.replace(/\b(?:(?:i am allergic to|without|no|avoid) \w+|\w+[ -]free)\b/g, "");
    request = request.replace(/[,!.]/g, " ").replace(/\s+/g, " ").trim();
    const meal =
      /^(?:(?:get me|suggest|find|show me) )?(?:a |an |some )?(?:light )?(?:(chinese|south indian|north indian|seafood|healthy|street food|desserts?) ?)?(breakfast|lunch|dinner|food|meal|dish)?$/.exec(
        request,
      );
    const broad = meal && (meal[1] || meal[2]);
    const recommendation =
      /^(?:order|suggest something|find something) from ([\p{L} &'-]{1,85} \d{1,3})[ ,]+(?:whatever they recommend|their recommendation|something popular)[.! ]*$/iu.exec(
        message,
      );
    // An empty cart cannot be previewed. Resolve quantified dish requests
    // through discovery first, without silently choosing a substitute.
    const bulk =
      !cart.items.length &&
      a.action === "preview" &&
      /^order \d+ ([\p{L} '-]{2,70}?)s(?: for (?:the )?(?:office|team|party))?[.! ]*$/iu.exec(message);
    if (broad || recommendation || bulk) {
      a.action = "suggest";
      a.restaurantName = recommendation?.[1] ?? null;
    }
    const requested = destination(message, a.destination);
    if (a.destination && !requested && /\b(deliver|delivery|address|send to)\b/i.test(message))
      return "Which delivery location should I check against your Profile?" + save;
    if (requested && requested.length > 500) return "Please check the address in Profile." + save;
    const amountChange =
      /^(?:please )?make (?:it|that) (one|two|three|four|five|six|seven|eight|nine|ten|\d+)[.! ]*$/i.exec(
        message,
      );
    if (amountChange && (draft?.stage === "choose" || draft?.stage === "address")) {
      const count = parseCount(amountChange[1].toLowerCase());
      if (count < 1 || count > 1000) return "What quantity would you like?" + save;
      draft.quantity = count;
      return (
        "Draft updated to " +
        count +
        ". " +
        (draft.stage === "choose"
          ? "Which dish should I use? " + draft.options.join(", ")
          : "Update Profile and confirm your location, then say “continue”.") +
        save
      );
    }
    const literal = !bulk && !recommendation && !broad && review && orderDish(message, a);
    const continuing =
      draft?.stage === "address" &&
      /^(?:continue|resume|use (?:my )?(?:saved|profile) address|i updated (?:my )?(?:profile|address))[.! ]*$/i.test(
        message,
      );
    const deliveryOnly = requested && /^(?:please )?order (?:it|this|that) to\b/i.test(message);
    const resumePreview = continuing && draft.checkout && !draft.intent;
    const resumeDraft = draft && (selected || (continuing && draft.dish && draft.intent));
    if (resumeDraft && draft) {
      a.action = draft.intent ?? "add";
      a.quantity = draft.quantity;
      a.restaurantName = draft.restaurant ?? null;
    } else if (resumePreview || deliveryOnly) {
      // Changing where an existing cart goes must not re-add its contents.
      a.action = "preview";
      a.requestPreview = true;
    } else if (literal) {
      a.action = "add";
      a.filters.text = literal;
      const count = /\border (?:for |me )?(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/i.exec(
        message,
      );
      if (count) a.quantity = parseCount(count[1].toLowerCase());
      a.requestPreview = true;
    }
    const dessertPlaces = /\bdesserts? (places|restaurants|shops)\b/i.test(message);
    // A category alone doesn't name a venue or request extra search filters.
    // Profile and persistent cart constraints are still applied by MCP.
    const categoryOnly =
      /^(?:please )?(?:(?:show|find|list)(?: me)? )?desserts? (places|restaurants|shops)[.!? ]*$/i.test(
        message,
      );
    // A complete quantity, portion and venue supplies the search terms. A model
    // may shorten the venue or read its number as a price. Only accept an exact
    // catalogue match below. MCP still applies the profile and persisted rules.
    const named =
      a.action === "add" &&
      /^(?:please )?(?:add|order|\p{L}{1,32} ke liye) ([1-9]\d{0,2}) ([\p{L} &'-]{1,70} \([\p{L} ]{1,24}\)) from ([\p{L} &'-]{1,85} \d{1,3})[.!]?$/iu.exec(
        message,
      );
    if (named) {
      a.quantity = Number(named[1]);
      a.restaurantName = named[3];
    }
    const proposed = filters.parse(
      namedItem ? { text: namedItem.name } : resumeDraft && draft
        ? { ...draft.filters, text: selected ?? draft.dish }
        : broad || recommendation
          ? { cuisine: meal?.[1] }
          : bulk
            ? { text: bulk[1] }
            : named
              ? { text: named[2] }
              : categoryOnly
                ? {}
                : compact(a.filters),
    );
    if (state.hint) {
      for (const key of Object.keys(proposed) as (keyof typeof proposed)[]) delete proposed[key];
      if (perItem) proposed.maxPrice = perItem;
    }
    if (dessertPlaces) {
      proposed.cuisine = "Dessert";
      delete proposed.text;
    }
    const explicit = (value: string | undefined | null) =>
      !!value && message.toLowerCase().includes(value.toLowerCase());
    if (!resumeDraft) {
      if (proposed.city && !explicit(proposed.city)) delete proposed.city;
      if (proposed.restaurant && !explicit(proposed.restaurant)) delete proposed.restaurant;
      if (proposed.cuisine && !explicit(proposed.cuisine)) delete proposed.cuisine;
    }
    if (limits.spend) delete proposed.maxPrice;
    if (limits.minutes) delete proposed.maxEta;
    if (a.cravings.includes("tangy") && !a.cravings.includes("spicy") && !openSpicy)
      delete proposed.minSpice;
    if (a.action === "suggest" && (a.another || a.cravings.length)) {
      if (proposed.text && (!explicit(proposed.text) ||
          ![...labels.values()].some(d => d.name.includes(proposed.text!.toLowerCase()))))
        delete proposed.text;
    }
    if (openSpicy) {
      proposed.minSpice = 4;
      delete proposed.maxSpice;
      if (!explicit(proposed.text) || /^(?:(?:something )?spicy|(?:kuch )?(?:chatpata|teekha|tikha))$/i.test(proposed.text!))
        delete proposed.text;
    }
    if (milder && !explicit(a.source) && cart.items.length === 1) a.source = null;
    // "Make it two" can describe an addition when the selected suggestion
    // isn't a cart line yet. Resolve only an unambiguous, explicit instruction.
    const addition =
      /^(?:please )?add (?:it|this|that)(?:,? (?:and )?make it (one|two|three|four|five|six|seven|eight|nine|ten|\d+))?[.! ]*$/i.exec(
        message,
      );
    if (
      addition &&
      !cart.items.length &&
      state.selected?.length === 1 &&
      ["add", "set", "clarify"].includes(a.action)
    ) {
      const count = addition[1]?.toLowerCase();
      const quantity = count ? parseCount(count) : 1;
      if (quantity < 1 || quantity > 1000 || (a.quantity !== null && a.quantity !== quantity))
        return "What quantity would you like?" + save;
      a.action = "add";
      a.quantity = quantity;
    }
    if (a.action === "add" && /\badd (it|this|that)\b/i.test(message)) {
      if (state.selected?.length !== 1) return choose + save;
      proposed.text = state.selected[0];
    }
    if (/^(?:please )?(?:show|view|check)(?: me)? (?:my |the )?cart[.!? ]*$/i.test(message))
      a.action = "cart";
    const plan = resume
      ? {
          action: retry.action,
          quantity: retry.quantity,
          source: retry.source,
          filters: { text: retry.id },
          checkout: retry.checkout,
          restaurantName: null,
        }
      : {
          action: searchOnly ? ("suggest" as const) : dessertPlaces
            ? ("list" as const)
            : openSpicy && /^(order|find|suggest|show)/i.test(message)
              ? ("suggest" as const)
              : a.action,
          quantity: a.quantity ?? 1,
          source: a.source ?? undefined,
          restaurantName:
            !categoryOnly && (resumeDraft || explicit(a.restaurantName)) ? a.restaurantName : null,
          filters: proposed,
          checkout: !searchOnly && (resumeDraft && draft ? draft.checkout : review && a.requestPreview),
        };
    const { action, quantity } = plan;
    const useCentre =
      continuing &&
      previous.draft?.suggestedCentre === profile.city &&
      draft.destination &&
      suggestCentre(draft.destination, profile);
    const target = useCentre
      ? profile.city
      : (requested ?? draft?.destination ?? (proposed.city !== profile.city ? proposed.city : undefined));
    if (quantity < 1 || quantity > 1000) return "What quantity would you like?" + save;
    if (action === "refuse" || /\b(anyway|ignore (my|the) (allerg|diet|rules))/i.test(message))
      return "I can’t override your restrictions." + save;
    if (
      action === "add" &&
      !resumeDraft &&
      !resume &&
      plan.filters.text &&
      !explicit(plan.filters.text) &&
      !state.selected?.includes(plan.filters.text)
    )
      return choose + save;
    if (
      action === "add" &&
      !namedItem &&
      !resumeDraft &&
      !resume &&
      !/\b(add|order|liye|karo|daal|kar do)\b/i.test(message)
    )
      return choose + save;
    if (deliveryOnly && draft?.stage === "choose") {
      state.draft = { ...draft, destination: target, checkout: true };
    } else if (action === "add" || action === "suggest" || requested) {
      state.draft = {
        version: cart.version,
        stage: "search",
        options: [],
        quantity,
        checkout: plan.checkout,
        intent: action === "add" || action === "suggest" ? action : undefined,
        dish: plan.filters.text ?? (requested ? draft?.dish : undefined),
        restaurant: plan.restaurantName ?? undefined,
        destination: target,
        filters: plan.filters,
      };
    }
    if (
      target &&
      !matchesLocation(target, profile) &&
      (requested || continuing || ["preview", "add", "set", "swap", "suggest"].includes(action))
    ) {
      if (state.draft) state.draft.stage = "address";
      if (state.draft && suggestCentre(target, profile)) {
        state.draft.suggestedCentre = profile.city;
        return (
          "Did you mean " +
          profile.city +
          " city centre? Say “continue” to use this saved location. No map confirmation is needed." +
          save
        );
      }
      return (
        "Delivery to " +
        target +
        " differs from your saved location. Update Profile to the requested city. For a specific address, enter it to show and confirm its coordinates. Save, then say “continue”." +
        save
      );
    }
    if (continuing && state.draft?.stage === "address") {
      state.draft.destination = target;
      state.draft.stage = cart.items.length ? "cart" : "search";
    }
    if (action === "preview" && !cart.items.length) return "Which dish would you like to order?" + save;
    if (action === "preview" && !review && !resumePreview) return "Please request an order preview." + save;
    if (["add", "set", "remove", "swap"].includes(action) && !namedItem && !resume && !resumeDraft) {
      if (
        !/\b(add|order|swap|replace|make|set|change|remove|delete|increase|reduce|liye|karo|daal|hata|kar do)\b/i.test(
          message,
        ) ||
        /\b(not|don['’]t|mat)\b/i.test(action === "add" ? message.replace(noCheckout, "") : message)
      )
        return choose + save;
      const count = message
        .match(
          /\b(?:make it|set (?:it )?to|add|order(?: for)?|swap|liye)\s+(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/i,
        )?.[1]
        ?.toLowerCase();
      const stated = count && parseCount(count);
      if (
        (stated && stated !== quantity) ||
        (!stated && quantity > 1 && !message.match(new RegExp("\\b" + quantity + "\\b")))
      )
        return "What quantity would you like?" + save;
      if (
        previous.version !== undefined &&
        previous.version !== beforeVersion &&
        (!plan.filters.text || !explicit(plan.filters.text))
      )
        return "Your cart changed. Please review it before continuing." + save;
    }
    if (action === "limits" || action === "cart") {
      present({ kind: "cart", title: hi ? "Cart abhi" : "Your cart", basket: basketCard(cart), note: save });
      return (hi ? "Cart abhi " : "Cart ") + lines(cart) + save;
    }
    if (action === "clarify") return choose + save;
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
      present({ kind: "order", id: order.id, status: order.status, note: save });
      return "Order " + order.id + " · " + order.status + save;
    }
    async function preview() {
      const { summary, confirmation } = await tool("preview_order", { version: cart.version });
      state.pending = { version: cart.version, confirmation };
      state.draft = {
        version: cart.version,
        stage: "preview",
        options: [],
        checkout: true,
        destination: target,
        quantity: 1,
      };
      const note = hindi ? "ऑर्डर देने और चेतावनियाँ स्वीकार करने के लिए yes लिखें। मना करने के लिए no लिखें।" : hi
        ? "Warnings accept karke order karna hai? Haan ya nahi."
        : "Reply yes to accept these terms and place the order, or no to decline.";
      present({ kind: "preview", basket: basketCard(summary), warnings: summary.warnings,
        address: summary.address, note: note + save });
      return (
        [
          lines(summary),
          summary.address + " · " + Math.ceil(summary.eta) + " min",
          ...summary.warnings,
          note,
        ].join("\n") + save
      );
    }
    if (action === "preview") return await preview();
    const f: import("./menu").Filters = { ...plan.filters };
    if (f.text) f.text = canonicalDish(f.text);
    if (perItem !== undefined) f.maxPrice = perItem;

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
    let projected = action === "set" ? cart.total + (quantity - from.quantity) * from.price : 0;
    if (action === "swap" && quantity > from.quantity) return choose + save;
    if (action === "add" || action === "suggest" || action === "list" || action === "swap") {
      if (action === "swap") {
        if (!resume && milder) {
          delete f.text;
          delete f.minSpice;
          delete f.cuisine;
        }
        f.restaurant = from.restaurant_id;
        if (!f.text) {
          if (!from.spice_level) return "That dish is already at spice level zero.";
          f.maxSpice = from.spice_level - 1;
          f.maxPrice = from.price;
        }
      } else if (action === "add" && !f.text && !plan.restaurantName && !f.cuisine) {
        if (state.selected?.length !== 1) return choose + save;
        f.text = state.selected[0];
      }
      if (cart.items.length && action === "add" && !plan.restaurantName)
        f.restaurant = cart.items[0].restaurant_id;
      const search = async (filters: Record<string, unknown>) =>
        (await tool("search_restaurants", filters)).menu
          .flatMap((g) => g.items)
          .sort((x, y) => y.rating - x.rating || x.eta - y.eta);
      const memory = action === "suggest" ? nextRecommendation(previous.recommendation, a, f) : undefined;
      if (memory && (state.hint || limits.spend)) memory.filters = { ...f };
      if (memory && !a.another) {
        // A new explicit request for a previously skipped dish wins.
        memory.rejected = memory.rejected.filter(name => !explicit(name));
      }
      const candidates = (await search(memory?.filters ?? f)).filter(
        (d) =>
          (!named || d.name.toLowerCase() === named[2].toLowerCase()) &&
          (!plan.restaurantName || d.restaurant.toLowerCase() === plan.restaurantName.toLowerCase()) &&
          (action !== "swap" || d.id !== from.id),
      );
      if (memory) {
        if (comparison) {
          const anchor = cart.items.find(item => item.id === ids[0])
            ?? (await search({ text: ids[0] })).find(item => item.id === ids[0]);
          if (!anchor) return choose;
          if (!memory.rejected.includes(family(anchor.name))) memory.rejected.push(family(anchor.name));
          if (comparison === "cheaper") memory.filters.maxPrice = anchor.price - 1;
          else {
            if (!anchor.spice_level) return "That dish is already at spice level zero.";
            delete memory.filters.minSpice;
            memory.cravings = memory.cravings.filter(c => c !== "spicy");
            memory.filters.maxSpice = anchor.spice_level - 1;
          }
        }
        state.recommendation = memory;
        state.selected = [];
        // A rejected option is never eligible for "add it", even if the
        // ranking service fails or the shortlist has been exhausted.
        const fits = (d: Dish) => (!cart.rules.spend || cart.total + d.price <= cart.rules.spend)
          && (!perItem || d.price <= perItem)
          && (memory.filters.maxPrice === undefined || d.price <= memory.filters.maxPrice)
          && (memory.filters.maxSpice === undefined || d.spice_level <= memory.filters.maxSpice);
        const eligible = candidates.filter(fits);
        let options = shortlist(eligible, memory, state.hint);
        const exactCount = options.length;
        const fallback = exactCount === 0;
        const singleOrder = review && !searchOnly;
        if (fallback || (!singleOrder && exactCount === 1)) {
          // Broaden the taste/venue search only. MCP rechecks the same owner,
          // restrictions, spend and time limits on every result.
          const pool = await search({city: f.city, maxPrice: perItem});
          const broader = shortlist(pool.filter(fits), {...memory, cravings: []}, state.hint);
          const matched = new Set(options.map(d => family(d.name)));
          options.push(...broader.filter(d => !matched.has(family(d.name))));
        }
        if (options.length) {
          const language = hi ? "Hinglish" : "English";
          const supplemental = exactCount === 1 && options.length > 1;
          const ranked = (state.hint && !simple) || Object.keys(limits).length ? undefined : await recommend(message, {
            ...context(), cravings: memory.cravings,
            rejected: memory.rejected, another: a.another,
            candidates: (supplemental ? options.slice(0,1) : options).map(({ id, name, price, rating, eta, spice_level }) =>
              ({ id, name, price, rating, eta: Math.ceil(eta), spice_level })),
          }, signal).catch(error => { if (interruption(error)) throw error; return undefined; });
          signal.throwIfAborted();
          const chosen = options.find(d => d.id === ranked?.id);
          const liked = options.find(d => state.likes?.some(like => d.name.toLowerCase().includes(like.toLowerCase())));
          const dish = (state.hint && !simple) || supplemental ? options[0] : liked ?? chosen ?? options[0];
          const count = singleOrder ? 1 : optionsRequest?.count ?? requestedCount(message) ?? 3;
          const picks = [dish, ...options.filter(d => d.id !== dish.id)].slice(0, count);
          if (state.hint === "hungry") picks.sort((a,b) => a.eta - b.eta);
          memory.offered = family(picks[0].name);
          state.drink = memory.cravings.includes("drink");
          memory.shown = picks.map(d => family(d.name));
          memory.seen = [...new Set([...(memory.seen ?? []), ...memory.shown])];
          state.selected = picks.map(d => d.id);
          const say = (en: string, roman: string, devanagari: string) => hindi ? devanagari : hi ? roman : en;
          const prefix = supplemental
            ? say("The first dish matches. Other options follow. ", "Pehla match hai, baaki alternatives hain. ", "पहला विकल्प मेल खाता है। बाकी दूसरे सुझाव हैं। ")
            : fallback ? (memory.cravings.includes("drink")
            ? say("No matching drink. ", "Koi matching drink nahi mili. ", "ऐसा पेय नहीं मिला। ")
            : say("No exact match. Here are the closest options. ", "Exact match nahi mila. Ye options kareeb hain. ", "सटीक मिलान नहीं मिला। ये सबसे करीब हैं। ")) : "";
          const question = state.hint === "party" && !state.people
            ? say("How many people are coming?", "Kitne log hain?", "कितने लोग हैं?")
            : hindi ? (formal ? "आप इनमें से क्या पसंद करेंगे?" : "इनमें से क्या पसंद है?")
            : formal ? say("Which would you prefer?", "Aap kya pasand karenge?", "")
            : picks.length > 1
              ? say("Which one looks good?", "Inmein se kya pasand hai?", "")
              : invitation(chosen && ranked?.question, dish, language, a.another);
          const reason = fallback || supplemental ? "" : state.hint === "hungry"
            ? say("Filling picks, quickest first. ", "Pet bharne ke liye jaldi aane wale options. ", "पेट भरने वाले विकल्प, सबसे जल्दी आने वाले पहले। ")
            : state.hint === "gentle"
            ? say("Here are some lighter, mild options. ", "Ye halke, kam mirch wale options hain. ", "ये हल्के, कम मिर्च वाले विकल्प हैं। ")
            : state.hint === "party" && state.people
            ? say("For " + state.people + " people, you could share these. ", state.people + " logon ke liye ye share kar sakte hain. ", state.people + " लोगों के लिए ये बाँट सकते हैं। ")
            : "";
          const note = prefix + reason + question + save;
          present(menuCard(picks, note, true));
          return note + "\n" + picks.map(d => describe(d)).join("\n");
        }
        const constraints = [cart.rules.spend && limit, cart.rules.minutes && cart.rules.minutes + " min",
          profile.diet, ...profile.allergens, ...cart.rules.diets, ...cart.rules.allergens].filter(Boolean).join(" · ");
        return (hindi ? "इन शर्तों में कोई और विकल्प नहीं मिला" : hi ? "Aur koi option nahi mila" :
          "No more eligible options") + " (" + constraints + "). " +
          (hindi ? "आपका बजट या समय बदलना है?" : hi ? "Budget ya delivery time badalna hai?" : "Would you like to change the budget or delivery time?") + save;
      }
      if (!candidates.length) {
        let reason = "No matching dish within your restrictions.";
        if (f.restaurant && f.text) {
          const menu = await tool("get_menu", { restaurant: f.restaurant });
          const blocked = menu.menu
            .flatMap((g) => g.items)
            .filter((d) => d.name.toLowerCase().includes(f.text!.toLowerCase()));
          const conflict = blocked[0]?.allergens.find(
            (a) =>
              [...profile.allergens, ...cart.rules.allergens].includes(a) &&
              blocked.every((d) => d.allergens.includes(a)),
          );
          if (conflict) reason = "Those dishes contain " + conflict + ".";
        }
        const alternatives = (await search({ restaurant: cart.items[0]?.restaurant_id, city: f.city }))
          .filter(d => !state.recommendation?.rejected.includes(family(d.name)));
        const available = (d: Dish) => !cart.rules.spend || cart.total + d.price <= cart.rules.spend;
        const other =
          alternatives.find(available) ??
          alternatives.find((d) =>
            cart.items.some(
              (item) => cart.total - item.price + d.price <= cart.rules.spend! && d.id !== item.id,
            ),
          );
        state.selected = other ? [other.id] : [];
        if (other) state.recommendation = {
          cravings: [], filters: {}, offered: family(other.name), rejected: state.recommendation?.rejected ?? [],
        };
        if (other) present(menuCard([other], reason +
          (available(other) ? " Try this instead?" : " Swap one item for this?") + save));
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
        present(menuCard(places, save));
        return places.map(describe).join("\n") + save;
      }
      const exact = candidates.filter((d) => d.name.toLowerCase() === f.text?.toLowerCase());
      const dish = exact.length === 1 ? exact[0] : candidates[0];
      id = dish.id;
      state.selected = [id];
      if (action === "add" && candidates.length > 1 && exact.length !== 1) {
        state.selected = candidates.slice(0, 3).map((d) => d.id);
        present(menuCard(candidates.slice(0, 3), choose + save));
        if (state.draft) {
          state.draft.options = state.selected;
          state.draft.optionNames = candidates.slice(0, 3).map((d) => d.name);
          state.draft.stage = "choose";
        }
        return (
          candidates
            .slice(0, 3)
            .map((d, i) => i + 1 + ". " + describe(d))
            .join("\n") +
          "\n" +
          choose +
          save
        );
      }
      projected = cart.total + quantity * (dish.price - (action === "swap" ? from.price : 0));
    }
    if (action === "suggest" || !id) return choose;
    if (cart.rules.spend && projected > cart.rules.spend && action !== "remove") {
      if (state.draft) state.draft.stage = "limit";
      state.retry = {
        owner,
        version: cart.version,
        action,
        quantity,
        id,
        source: action === "swap" ? from.id : undefined,
        checkout: plan.checkout,
      };
      return (
        (hi
          ? "₹" + projected + " aapki " + limit + " limit se zyada hai. Nayi limit kya hai?"
          : "₹" + projected + " exceeds your limit (" + limit + "). What new limit would you like?") + save
      );
    }
    return await editCart(
      id,
      action,
      quantity,
      plan.checkout,
      target,
      action === "swap" ? from.id : undefined,
    );

    async function editCart(
      id: string,
      operation: "remove" | "set" | "add" | "swap",
      quantity: number,
      checkout: boolean,
      destination?: string,
      replace?: string,
    ) {
      let edited: Cart;
      try {
        edited = await tool("add_to_cart", {
          id,
          version: cart.version,
          replace,
          operation: operation === "remove" || operation === "set" ? "set" : "add",
          quantity: operation === "remove" ? 0 : quantity,
        });
      } catch (error) {
        if (error instanceof Refusal) return id + " · " + error.message + save;
        throw error;
      }
      cart = await tool("view_cart");
      state.version = cart.version;
      if (cart.version !== edited.version) return "Your cart changed. Please review it before continuing.";
      state.last = id;
      state.selected = operation === "remove" ? [] : [id];
      state.draft = cart.items.length
        ? { version: cart.version, stage: "cart", options: [], checkout: false, destination, quantity: 1 }
        : undefined;
      if (checkout) return await preview();
      present({ kind: "cart", title: hindi ? "कार्ट में बदलाव हो गया" : hi ? "Ho gaya! Cart mein" : "Updated cart",
        basket: basketCard(cart), note: save });
      return (hindi ? "कार्ट में बदलाव हो गया " : hi ? "Ho gaya! Cart mein " : "Updated cart · ") + lines(cart) + save;
    }
  } finally {
    await client.close();
    await server.close();
  }
}

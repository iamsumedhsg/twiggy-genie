import type { Dish } from "../menu";
import type { Price } from "./reconcile";
import { family } from "./recommendations";
import dishes from "../../twiggy_genie_v1/dishes.json" with { type: "json" };
import restaurants from "../../twiggy_genie_v1/restaurants.json" with { type: "json" };

const diets = {
  veg: (d: Dish) => d.veg_type === "veg",
  jain: (d: Dish) => d.jain_friendly,
  eggetarian: (d: Dish) => d.veg_type === "veg" || d.veg_type === "egg",
  nonveg: (d: Dish) => d.veg_type === "nonveg",
  vegan: (d: Dish) => d.veg_type === "veg" && !d.allergens.some(a => a === "dairy" || a === "egg"),
  any: () => true,
};
type Diet = keyof typeof diets;
type Part = { diet: Diet; count: number };
type Group = { people: number; parts: Part[]; food?: string; price?: Price };

const numbers = ["zero","one","two","three","four","five","six","seven","eight","nine","ten"];
const count = (word: string) => /^\d+$/.test(word) ? Number(word) : numbers.indexOf(word);
const foodNames = new Set([
  ...dishes.map(d => family(d.name).toLowerCase()),
  ...restaurants.map(r => r.cuisine.toLowerCase()),
  "pizza", "dosa", "idli", "thali",
]);

export const addGroup = /^add (?:all|them all|all of (?:them|these))(?: to (?:my |the )?cart)?[.! ]*$/i;

// Only consume complete group requests. Leave extra qualifiers to restriction extraction.
export function groupRequest(text: string): Group | undefined {
  text = text.replace(/^(?:hey|hi|hello)(?: genie)?[,! ]+/, "")
    .replace(/[., ]+(?:please )?show (?:me |us )?the (?:plan|basket|quote) first$/, "");
  const limit = /\b(?:everything )?(under|below|within|up to|budget(?: of)?) (?:₹|rs\.?|inr)? *(\d+(?:,\d{3})*)(?: total)?\b/.exec(text);
  const price: Price | undefined = limit ? {
    value: Number(limit[2].replaceAll(",", "")),
    comparison: /^(under|below)$/.test(limit[1]) ? "lt" : "lte",
  } : undefined;
  const body = (limit ? text.replace(limit[0], "") : text).replace(/[ ,]+/g, " ").trim()
    .replace(/^feed /, "food for ")
    .replace(/^(?:plan|suggest|build|make|order|find|recommend|get)(?: me| us)? /, "")
    .replace(/^(?:an? )?(?:affordable )?/, "");
  const match = /^(?:(.+?) )?(?:for (?:a group of )?|group of |party of )(\w+)(?: people| persons| friends| guests)?(.*)$/.exec(body);
  const hindi = /^(\w+) (?:log|logon) ke liye (?:khana|food|meal|dinner|lunch)(?: suggest karo| plan karo)?(.*)$/.exec(body);
  if (!match && !hindi) return;
  const people = count(match?.[2] ?? hindi![1]);
  if (people < 2 || people > 1000) return;
  const parts: Part[] = [];
  let rest = match?.[3] ?? hindi![2];
  while (rest) {
    const part = /^ (?:including |with |and |aur )?(\w+) (?:are |is )?(vegetarian|veg|jain|eggetarian|non[ -]?veg|vegan)s?\b/.exec(rest);
    if (!part || count(part[1]) < 1) return;
    const diet = part[2].replace("vegetarian","veg").replace(/[ -]/g,"") as Diet;
    const same = parts.find(p => p.diet === diet);
    if (same) same.count += count(part[1]);
    else parts.push({ diet, count: count(part[1]) });
    rest = rest.slice(part[0].length);
  }
  const remaining = people - parts.reduce((sum, p) => sum + p.count, 0);
  if (remaining > 0) parts.push({ diet: "any", count: remaining });
  const subject = match?.[1]?.replace(/ party$/, "");
  const generic = /^(?:(?:group|party) )?(?:meal|basket|cart|order|food|lunch|dinner|breakfast)$/;
  const food = subject && !generic.test(subject) ? subject : undefined;
  if (food && !foodNames.has(food)) return;
  return { people, parts, price, food };
}

type Portion = Part & { dish: Dish };
export function groupPlan(menu: { items: Dish[] }[], group: Group, budget: number) {
  let best: { portions: Portion[]; total: number; score: number; variety: number } | undefined;
  let cheapest = Infinity;
  for (const { items } of menu) {
    const pool = items.filter(d => group.food
      ? [d.name, d.cuisine].some(label => label.toLowerCase().includes(group.food!))
      : d.cuisine !== "Desserts");
    const groups = group.parts.map(part => ({ part, choices: pool.filter(diets[part.diet]) }));
    if (groups.some(g => !g.choices.length)) continue;
    // Always try the cheapest single option per subgroup before ruling out a venue.
    for (const mode of ["rating", "price", "minimum"]) {
      const portions: Portion[] = [];
      for (const {part, choices} of groups) {
        choices.sort((a,b) => (mode === "rating" ? b.rating - a.rating : 0) || a.price - b.price);
        const distinct = choices.filter((dish, i) =>
          choices.findIndex(other => family(other.name) === family(dish.name)) === i);
        const size = Math.min(distinct.length, part.count, mode === "minimum" ? 1 : part.count >= 4 ? 3 : 2);
        distinct.slice(0, size).forEach((dish, i) => portions.push({
          dish, diet: part.diet, count: Math.floor(part.count / size) + Number(i < part.count % size),
        }));
      }
      const total = portions.reduce((sum,p) => sum + p.count * p.dish.price, 0);
      cheapest = Math.min(cheapest, total);
      if (total > budget) continue;
      const score = portions.reduce((sum,p) => sum + p.count * p.dish.rating, 0);
      const variety = new Set(portions.map(p => family(p.dish.name))).size;
      if (!best || variety > best.variety || (variety === best.variety &&
          (score > best.score || (score === best.score && total < best.total))))
        best = { portions, total, score, variety };
      break;
    }
  }
  if (!best) return { cheapest };
  const quantities = new Map<string, number>();
  for (const { dish, count } of best.portions)
    quantities.set(dish.id, (quantities.get(dish.id) ?? 0) + count);
  const candidate = Array.from(quantities, ([id, quantity]) => ({id, quantity}));
  const labels = { veg: "Vegetarian", jain: "Jain friendly", eggetarian: "Eggetarian",
    nonveg: "Non-veg", vegan: "Veg with no listed dairy or egg", any: "Others" };
  const notes = best.portions.filter(p => p.diet !== "any" || group.parts.length > 1).map(({diet, count, dish}) =>
    labels[diet] + " · " + count + " × " + dish.name);
  const portions = best.portions.map(({dish, count, diet}) => ({id: dish.id, count, diet}));
  return { cheapest, candidate, notes, total: best.total, portions };
}

export function fitsGroup(items: (Dish & {quantity: number})[], portions: (Part & {id: string})[]) {
  const remaining = new Map(items.map(d => [d.id, d.quantity]));
  for (const {id, count, diet} of portions) {
    const dish = items.find(d => d.id === id);
    if (!dish || !diets[diet](dish)) return false;
    remaining.set(id, remaining.get(id)! - count);
  }
  return [...remaining.values()].every(n => n === 0);
}

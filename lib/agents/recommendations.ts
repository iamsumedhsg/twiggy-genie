import type { Dish, Filters } from "../menu";
import type { Action } from "./contracts";
import type { State } from "./state";

type Memory = NonNullable<State["recommendation"]>;
export const family = (name: string) => name.split(" (")[0];

// The catalogue has no temperature field. Use typical serving styles only
// to shortlist food, never as an allergen check or delivery guarantee.
const cold = new Set(["Rasmalai", "Fruit Custard", "Quinoa Salad", "Sprouts Chaat", "Paneer Tikka Salad"]);
const ambient = new Set(["Bhel Puri", "Pani Puri", "Peanut Chikki", "Chocolate Brownie"]);
const sweet = new Set(["Rasmalai", "Fruit Custard", "Gulab Jamun", "Chocolate Brownie", "Peanut Chikki"]);
const light = new Set(["Sprouts Chaat", "Paneer Tikka Salad", "Quinoa Salad", "Rava Upma", "Idli Sambar",
  "Millet Khichdi", "Fruit Custard", "Bhel Puri", "Pani Puri"]);
const tangy = new Set(["Bhel Puri", "Pani Puri", "Dabeli", "Sprouts Chaat", "Pav Bhaji", "Lemon Rice"]);

export function nextRecommendation(prior: Memory | undefined, action: Action, filters: Filters): Memory {
  const rejected = new Set(prior?.rejected);
  if (action.another && prior) {
    for (const name of prior.seen ?? prior.shown ?? (prior.offered ? [prior.offered] : [])) rejected.add(name);
  }
  const inherited = action.another && prior ? { ...prior.filters } : {};
  // A named item or a selected ID would pin the next search to the rejected dish.
  delete inherited.text;
  if (action.cravings.length && !action.cravings.includes("spicy")) delete inherited.minSpice;
  return {
    cravings: action.another && !action.cravings.length && prior ? prior.cravings : action.cravings,
    filters: { ...inherited, ...filters },
    rejected: [...rejected], seen: prior?.seen ?? prior?.shown,
  };
}

export function shortlist(candidates: Dish[], memory: Memory, hint?: State["hint"]) {
  const seen = new Set(memory.rejected);
  const score = (d: Dish) => {
    const name = family(d.name);
    switch (hint) {
      case "hungry": return d.eta;
      case "gentle": return d.spice_level * 100 + d.eta;
      case "party": return /combo|large|family|platter/i.test(d.name) ? 0 : 1;
      case "cool": return cold.has(name) ? 0 : 1;
      default: return 0;
    }
  };
  return [...candidates].sort((a,b) => score(a) - score(b)).filter(d => {
    const name = family(d.name);
    if (seen.has(name)) return false;
    const matches = (hint !== "gentle" || d.spice_level <= 2) && memory.cravings.every(preference => {
      switch (preference) {
        case "drink": return /\b(tea|chai|coffee|juice|lassi|milkshake|soda|sharbat|smoothie|lemonade|drink)\b/i.test(name);
        case "warm": return !cold.has(name) && !ambient.has(name);
        case "cold": return cold.has(name) || /lassi|ice cream|smoothie|juice|lemonade/i.test(name);
        case "light": return light.has(name);
        case "sweet": return sweet.has(name);
        case "filling": return !sweet.has(name) && !light.has(name) && !ambient.has(name);
        case "spicy": return d.spice_level >= 4;
        case "tangy": return tangy.has(name) || d.spice_level >= 4;
      }
    });
    if (matches) seen.add(name);
    return matches;
  }).slice(0, 24);
}

// Model prose is limited to a single invitation. Dish names and every
// factual detail are inserted by the server from the selected MCP result.
const words = {
  Hinglish: "achha accha phir toh to chalo aur ek baar is yeh ye kaisa kaisi rahega rahegi chalega chalegi try karein karoge karogi kya khana pasand hai aayega aayegi mood mein ho thand mausam aaj ke liye kuch ab batao ka mann".split(" "),
  English: "how about what would you like to try instead for a change today maybe fancy feel in the mood something different this time then shall we go with".split(" "),
};
export function invitation(question: string | undefined, dish: Dish, language: keyof typeof words, another: boolean) {
  const fallback = language === "Hinglish"
    ? (another ? "Achha, phir {dish} try karoge?" : "{dish} kaisa rahega?")
    : (another ? "How about {dish} instead?" : "How about {dish}?");
  const parts = question?.split("{dish}");
  const tokens = parts?.join(" ").toLowerCase().replace(/[,?]/g, " ").trim().split(/\s+/);
  const valid = parts?.length === 2 && question?.endsWith("?") && question.indexOf("?") === question.length - 1 &&
    tokens && tokens.length >= 2 && tokens.every(word => words[language].includes(word));
  return (valid && question ? question : fallback).replace("{dish}", dish.name);
}

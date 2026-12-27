import type { ChatCard } from "./cards";

// Only consume whole clauses. Unrecognized qualifiers still need restriction extraction.
export function conversationalText(message: string) {
  return message.trim().toLowerCase().replace(/\s+/g, " ").replace(/’/g, "'")
    .replace(/^(?:(?:hi|hey|hello)(?: genie)?|(?:arre )?bhai|thanks|thank you)[,!. ]+/, "")
    .replace(/[.!?]+$/, "");
}

export function compoundRequest(message: string) {
  const text = conversationalText(message);
  const cartOnly = text.match(/^(.+?),? (?:(?:and|but) )?(?:don't|do not) (?:check ?out|place (?:the |my |an )?order)(?: yet)?$/);
  if (cartOnly && !message.includes("?")) {
    const edit = cartOnly[1].replace(/ and (?:tell|show) me the (?:new )?total$/, "");
    const add = /^add (?:(?:one|1) )?(d\d{4})(?: to (?:my |the )?cart)?$/.exec(edit);
    if (add) return { kind:"add", id:add[1].toUpperCase(), language:"English" } as const;
    if (/^make (?:it|that) (?:two|2)$/.test(edit))
      return { kind:"double", language:"English" } as const;
  }
  const search = text.replace(/[, ]+abhi cart mein mat daalna$/, "")
    .replace(/[, ]+just show me the options$/, "");
  if (/^(?:bahut bhook lagi hai[, ]+)?₹?\d+ ke andar (?:kuch )?spicy veg (?:options|dishes) dikhao$/.test(search))
    return { kind:"search", query:search, language:"Hinglish", filters:{minSpice:4, veg:true} } as const;
  if (/^(?:(?:i'm|i am) vegetarian(?: and allergic to [a-z]+)?[., ]+)?(?:suggest|show|find)(?: me)? (?:one|two|three|four|five|[1-5]) mild (?:dishes|options) (?:under|within) ₹?\d+$/.test(search))
    return { kind:"search", query:search, language:"English", filters:{maxSpice:2} } as const;
}

export type QuotedBasket = Extract<ChatCard, {kind:"cart"}>["basket"];
export function quoteComparison(basket: QuotedBasket) {
  const price = Math.min(...basket.items.map(item => item.price));
  const names = basket.items.filter(item => item.price === price).map(item => item.name + " (" + item.id + ")");
  return "Lowest price in the proposed basket · ₹" + price + " each\n" + names.join(", ") +
    "\nBasket ETA " + Math.ceil(basket.eta) + " min";
}

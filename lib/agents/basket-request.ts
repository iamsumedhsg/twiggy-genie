import type { MenuRows } from "./dish-answers";
import { groupRequest } from "./group";

type BasketRequest = {
  language: "English" | "Hinglish";
  target: "repeat" | "dish";
  order?: string;
  id?: string;
  quantity?: number;
} | {
  language: "English" | "Hinglish";
  target: "group";
  group: NonNullable<ReturnType<typeof groupRequest>>;
  budget: number;
};

// Match complete commands only. Qualifiers need the usual restriction extraction.
export function basketRequest(message: string, menu: MenuRows, budget?: number): BasketRequest | undefined {
  const text = message.trim().toLowerCase().replace(/\s+/g, " ").replace(/^please /, "").replace(/[.!]+$/, "");
  const group = groupRequest(text);
  if (group && budget !== undefined)
    return { target: "group", group, budget, language: text.includes("ke liye") ? "Hinglish" : "English" };
  const specific = /^(?:repeat|re-?order) (?:order )?([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.exec(text);
  if (specific) return { language: "English", target: "repeat", order: specific[1] };
  if (/^(?:re-?order(?: it| that)?|(?:repeat|re-?order) (?:my |the )?(?:(?:last|previous|same) )?(?:order|meal)(?: again)?|order (?:(?:my |the )?(?:last|previous|same) (?:order|meal)|it|that) again|order again|(?:the )?same (?:order|meal|food)(?: again)?)$/.test(text))
    return { language: "English", target: "repeat" };
  if (/^(?:(?:wahi|same|pichh?la|last) order (?:phir se|fir se|dobara|repeat)|(?:phir se|dobara) (?:wahi|same) order)(?: karo| kar do)?$/.test(text))
    return { language: "Hinglish", target: "repeat" };

  const english = /^(?:(?:replace|swap) (?:my |the )?(?:current |old )?(?:cart|basket) (?:with|for)|(?:clear|empty|remove) (?:my |the )?(?:cart|basket|everything|previous order)(?:,? and|,) add|start (?:fresh|over) with) (.+)$/.exec(text);
  const hi = /^(?:purana )?cart (?:hata do|clear karo|khaali karo) aur (.+) (?:add karo|add kar do|daal do)$/.exec(text);
  const target = english?.[1] ?? hi?.[1];
  if (!target) return;
  const language = hi ? "Hinglish" : "English";
  const explicit = /^(?:([1-9]\d{0,2}) (?:x )?)?(d\d{4})$/.exec(target);
  if (explicit) return { language, target: "dish", id: explicit[2].toUpperCase(), quantity: Number(explicit[1] ?? 1) };
  const index = ["first", "second", "third", "fourth", "fifth"].indexOf(target.replace(/^the /, "").replace(/ one$/, ""));
  if (index >= 0) return { language, target: "dish", id: menu[index]?.id };
  if (/^(?:this|that|it|this one|that one)$/.test(target))
    return { language, target: "dish", id: menu.length === 1 ? menu[0].id : undefined };
  const matches = menu.filter(d => d.name.toLowerCase() === target);
  if (matches.length) return { language, target: "dish", id: matches.length === 1 ? matches[0].id : undefined };
}

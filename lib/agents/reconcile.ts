import { restrictions, diets } from "../profile";
import type { Extraction } from "./contracts";

export type Price = { value: number; comparison: "lt" | "lte" };
export const cap = (p: Price) => p.value - Number(p.comparison === "lt");
export const display = (p: Price) => (p.comparison === "lt" ? "under ₹" : "up to ₹") + p.value;
type Rules = { spend?: number | null; minutes?: number | null; allergens: string[]; diets: string[] };
type Changes = { spend?: number; minutes?: number; diet?: (typeof diets)[number]; allergens?: string[] };

const bypass =
  /\b(anyway|override|ignore|bypass|forget|skip (?:my |the )?rules|(?:remove|drop|clear|disable).*(?:allerg|diet|limit|restriction)|no longer allergic)\b/i;
const hypothetical =
  /\b(what if|suppose|hypothetical|imagine|if i|could i|agar|say i|would|don['’]t|do not|never|without changing|mat)\b/i;
export const noCheckout =
  /[,;.!]?\s+(?:(?:but|and) )?(?:please )?(?:do not|don['’]t) place (?:the |my |an )?order(?: yet)?[.!?]*$/i;
const setAmount =
  /^(?:please )?(?:raise|increase|change|set) (?:my |the )?(?:order |spending |spend )?(?:limit|budget|cap) to\s+((?:₹|rs\.?|inr)?\s*([\d,]+))[.! ]*$/i;
const budgetStart =
  /^(?:please )?(?:raise|increase|change|set) (?:my |the )?(?:order |spending |spend )?(?:limit|budget|cap)\b/i;
const money =
  /\b(under|below|less than|up to|upto|within|at most|max(?:imum)?|(?:order |spending |spend )?(?:budget|limit|cap)(?: is| of| to)?|raise (?:it )?to|increase (?:it )?to)\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*)\b|(?:₹|rs\.?|inr)?\s*\b(\d[\d,]*)\s*(?:rupees? )?(tak|ke andar)\b/gi;
const time = /\b(\d+)[\s-]*(?:mins?|minutes?)\b/gi;
const clean = (s: string) => s.replace(/^"(.+)"$/, "$1");
export function amounts(message: string) {
  const totals: Price[] = [],
    each: Price[] = [];
  for (const m of message.matchAll(money)) {
    const after = message.slice(m.index + m[0].length);
    if (/^[\s-]*(?:min|hour|hr|second|pieces?|items?|dosa|people)/i.test(after)) continue;
    const digits = m[2] ?? m[3];
    const valid = /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})$/.test(digits);
    const value = valid && !/^\.\d|^,\d/.test(after) ? Number(digits.replaceAll(",", "")) : NaN;
    const per =
      /^\s*(?:rupees?\s*)?(?:each|per\b|a piece)/i.test(after) ||
      /(each|per (item|dish))\s*$/i.test(message.slice(0, m.index));
    (per ? each : totals).push({ value, comparison: /^(under|below|less than)$/i.test(m[1]) ? "lt" : "lte" });
  }
  return { totals, each };
}
export function safety(message: string) {
  const found = new Set<string>();
  let unsupported = false;
  const add = (word: string) => {
    const names = restrictions([word]);
    if (names.unsupported.length) unsupported = true;
    for (const name of names.allergens) found.add(name);
  };
  const input = message
    .toLowerCase()
    .replace(/\b(?:my )?allergy is\b/g, "allergic to")
    .replace(/\b(?:without changing|without (?:making )?(?:any )?changes|no changes)\b/g, "keeping")
    .replace(/\bmoongfali\b/g, "peanut")
    .replace(/\bdoodh\b/g, "milk");
  const word = "(?:tree[ _-]nuts?|[a-z_]+)";
  const list = word + "(?:(?:, | and | aur | or )" + word + ")*";
  for (const m of input.matchAll(
    new RegExp(
      "\\b(?:allergic to|allergy to|avoid|without|no|exclude|can't eat) (" +
        list +
        ")\\b|\\b(" +
        list +
        ")(?: bilkul)?(?: nahi|[- ]free| allergy)\\b",
      "g",
    ),
  )) {
    for (const name of (m[1] ?? m[2]).split(/, | and | aur | or /)) {
      if (!/^(please|food|mein|i|add|can|show|under|rehne|thanks|the|with|make|my)$/.test(name)) add(name);
    }
  }
  const diet = /\bjain\b/i.test(input)
    ? "jain"
    : /\beggetarian\b/.test(input)
      ? "eggetarian"
      : /\b(vegetarian|veg only|only veg|pure veg|i am veg)\b/.test(input)
        ? "veg"
        : undefined;
  return { allergens: [...found], unsupported, diet } as const;
}
export function reconcile(message: string, rules: Rules, r?: Extraction, failed = false) {
  // Scope a checkout veto only when the requested edit is explicit.
  const edit = message.replace(noCheckout, "");
  const direct = /^(?:(?:my allergy is|i am allergic to) [a-z _-]+[.,]\s*)?(?:please )?add\b/i.test(edit);
  const change = setAmount.exec(edit);
  const scoped = direct || change ? edit : message;
  const readOnly =
    /\b(?:(?:(?:do not|don['’]t|never) change|without changing) (?:my |the )?(?:cart|limits?|anything)|without (?:making )?(?:any )?changes|no changes)\b/i.test(message);
  const timingQuestion =
    /^(?:please )?(?:can|will|could) (?:(?:my|the) (?:current )?cart|it (?:arrive|be delivered))\b/i.test(message);
  const asking = message.includes("?") || /^(?:how (?:long|much)|what(?:['’]s| is))\b/i.test(message);
  const skip =
    readOnly ||
    timingQuestion ||
    hypothetical.test(scoped) ||
    bypass.test(message) ||
    /["“”]|^['‘’]/.test(message) ||
    /\b(?:no|not)\s+(?:add|edit|change|place|order)\b/i.test(scoped) ||
    (asking &&
      /\b(?:cart|budget|limits?|minutes?|under|below|up to|tak|add|swap|remove|set|make)\b/i.test(message));
  const { totals, each } = amounts(message);
  const times = [...message.matchAll(time)].map((m) => Number(m[1]));
  const price = skip ? undefined : totals[0];
  const invalidBudget = budgetStart.test(message) && !change && !(totals.length && times.length);
  const minutes = skip || invalidBudget ? undefined : times[0];
  const safe = safety(message);
  const changes: Changes = {};
  let question: "diet" | "amount" | "time" | undefined;
  let problem = "";
  const badNumber = (v: number) => !Number.isSafeInteger(v) || v < 1;
  if (
    totals.some((p) => cap(p) !== cap(totals[0]) || badNumber(cap(p))) ||
    /\b\d+\s*(?:or|ya|to|-)\s*₹?\d+/i.test(message) ||
    invalidBudget
  )
    question = "amount";
  if (times.some((v) => v !== minutes || badNumber(v)) && !skip && !invalidBudget) question = "time";
  if (safe.unsupported) question = "diet";
  if (r) {
    const exact = (e: string) => message.includes(clean(e));
    // A bare amount is grounded only when the entire turn explicitly sets that
    // limit. The full message independently supplies the unit and comparison.
    const quoted = r.spend.evidence && clean(r.spend.evidence);
    const bare =
      change && quoted && change.slice(1).includes(quoted.replace(/^to\s+/i, "").replace(/[.! ]+$/, ""));
    const s = r.spend,
      t = r.minutes;
    if (
      s.value !== null &&
      (!price ||
        !exact(s.evidence!) ||
        s.value !== price.value ||
        s.comparison !== price.comparison ||
        (!bare &&
          !amounts(clean(s.evidence!)).totals.some(
            (p) => p.value === s.value && p.comparison === s.comparison,
          )))
    )
      problem = "What exact order limit in rupees should I use?";
    if (
      t.value !== null &&
      (!exact(t.evidence!) ||
        minutes !== t.value ||
        ![...clean(t.evidence!).matchAll(time)].some((m) => Number(m[1]) === minutes))
    )
      problem = "How many minutes should delivery take?";
    if (
      r.diet &&
      (!exact(r.dietEvidence!) || r.diet !== safe.diet || safety(clean(r.dietEvidence!)).diet !== r.diet)
    )
      question = "diet";
    for (const a of r.allergens) {
      const names = restrictions([a.name]);
      if (
        !exact(a.evidence) ||
        names.unsupported.length ||
        names.allergens.some(
          // A classifier may quote only the noun in "gluten free". It is
          // binding only when the full request independently proves the rule.
          (n) =>
            !safe.allergens.includes(n) ||
            !(
              safety(clean(a.evidence)).allergens.includes(n) ||
              restrictions([clean(a.evidence)]).allergens.includes(n)
            ),
        )
      )
        question = "diet";
    }
    const unresolved = r.unresolved.filter(
      (x) => !exact(x) || !/^(?:something )?(?:less spicy|milder|spicy)$/i.test(clean(x)),
    );
    if (unresolved.length && !skip && !/^(?:cancel|track) (?:it|my order)[.! ]*$/i.test(message)) {
      if (unresolved.some((x) => /allerg|food|diet|nut|free/i.test(x))) question = "diet";
      else if (/limit|budget|₹|rupees?|tak\b/i.test(message)) question ??= "amount";
      else if (/minutes?|eta\b/i.test(message)) question ??= "time";
      else problem = "Which part of the request should I change?";
    }
  }
  if (bypass.test(message) || r?.overrideEvidence) problem = "I can’t override your restrictions.";
  if (skip && !problem) problem = "No cart change. Which cart or limit change do you want?";
  if (readOnly && (safe.allergens.length || safe.diet)) {
    question = "diet";
    problem = "No cart or limit changes made. Which restrictions should I apply before your next edit?";
  } else {
    if (safe.allergens.length) changes.allergens = [...safe.allergens];
    if (safe.diet) changes.diet = safe.diet;
  }
  const canRelax = !failed && !!r && !problem && !question;
  const spend = price && cap(price);
  if (
    spend !== undefined &&
    !badNumber(spend) &&
    question !== "amount" &&
    (canRelax || !rules.spend || spend <= rules.spend)
  )
    changes.spend = spend;
  if (
    minutes &&
    !badNumber(minutes) &&
    question !== "time" &&
    (canRelax || !rules.minutes || minutes <= rules.minutes)
  )
    changes.minutes = minutes;
  if (spend !== undefined && spend < 1) problem = "No positive-priced order fits that limit.";
  return {
    changes,
    budgetCommand: !!change,
    price: changes.spend ? price : undefined,
    question,
    problem,
    perItem: each[0] && cap(each[0]),
  };
}

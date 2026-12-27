import type { Action } from "./contracts";
import type { Draft } from "./state";

export type Exchange = {
  user: string;
  genie: string;
  question?: string | null;
  intent?: string | null;
  dishes?: { name: string }[] | null;
};

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{M}\d]{3,}/gu) ?? [];

const isRequest = (turn: Exchange) => turn.intent === "shopping" || turn.intent === "food";

// The final four are always consecutive. Older rows are reference material only.
export function recall(turns: Exchange[], message: string) {
  const opening = turns.find(isRequest);
  const terms = new Set(words(message));
  const back = /\b(earlier|before|previous\w*|again|same|those|remember|original\w*|first|pehl[aei]|shuru|wapas|dobara|wahi)\b/i.test(message);
  const matches = turns.slice(0, -4).flatMap((turn, index) => {
    if (turn === opening) return [];
    const names = turn.dishes?.map(d => d.name).join(" ") ?? "";
    const overlap = new Set(words(turn.user + " " + names).filter(w => terms.has(w))).size;
    const score = overlap * 2 + (back && names ? 1 : 0);
    return score > (back ? 0 : 2) ? [{ turn, score, index }] : [];
  });
  matches.sort((a, b) => b.score - a.score || b.index - a.index);
  const keep = new Set(matches.slice(0, 3).map(m => m.turn));
  return turns.filter((turn, i) => i >= turns.length - 4 || turn === opening || keep.has(turn));
}

// Keep exchanges in order. Do not forward tool traces, consent tokens,
// order UUIDs or the address line of a server-generated checkout preview.
export function dialogue(turns: Exchange[]) {
  const ids = /\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/gi;
  const opening = turns.findIndex(isRequest);
  return turns.map(({ user, genie, dishes }, i) => ({
    user: user.replace(ids, "[order]").slice(0, i < turns.length - 4 ? 400 : 800),
    ...(dishes?.length && { shownDishes: dishes.slice(0, 5).map(d => d.name.slice(0, 100)) }),
    ...(i < turns.length - 4 && { recalled: true }),
    ...(i === opening && { opening: true }),
    genie: genie
      .replace(/^.* · \d+ min$/gm, "[delivery summary]")
      .replace(ids, "[order]")
      .slice(0, i < turns.length - 4 ? 400 : 1200),
  }));
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\d]+/gu, " ")
    .trim();

export function matchesLocation(target: string, profile: { city: string; address: string }) {
  const requested = normalize(target);
  const city = normalize(profile.city);
  if (!requested) return false;
  if (requested === city) return true;
  if (!profile.address) return requested === city + " city centre" || requested === city + " city center";
  const saved = normalize(profile.address + " " + profile.city);
  return (" " + saved + " ").includes(" " + requested + " ") || normalize(profile.address) === requested;
}

// A one-letter typo in a bare city name can prompt for clarification.
// It must never authorize delivery or discard a more specific neighbourhood.
export function suggestCentre(target: string, profile: { city: string; address: string }) {
  const requested = normalize(target);
  const city = normalize(profile.city);
  return (
    !profile.address &&
    /^[a-z]+$/.test(requested) &&
    requested.length === city.length &&
    [...city].filter((letter, index) => letter !== requested[index]).length === 1
  );
}

export function destination(message: string, proposed: string | null) {
  const direct =
    /\b(?:deliver(?:ed|y)?(?: it)? to|order (?:it|this|that) to|send (?:it )?to|drop (?:it )?at)\s+(.+?)(?=\s+(?:under|below|within|in \d+|and |with |before |for (?:₹|rs\.?\s*\d))|[.!?]*$)/iu.exec(
      message,
    );
  if (direct) return direct[1].replace(/,?\s+please$/i, "").trim();
  return proposed && message.toLowerCase().includes(proposed.toLowerCase()) ? proposed : undefined;
}

// The planner can return "preview" and omit a named dish. A literal request
// still needs discovery. Bare checkout and general recommendations stay separate.
export function orderDish(message: string, action: Action) {
  const order = /^(?:please )?(?:place (?:an? |the )?order for |order (?:me )?)(.+)$/iu.exec(message);
  if (!order || !["preview", "add", "suggest", "clarify", "limits"].includes(action.action)) return;
  const words = order[1]
    .replace(/^(?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s+/i, "")
    .split(/\s+(?:under|below|up to|within|from|for|with|without|and|deliver|to|in \d+)\b|[,!?]/i)[0]
    .replace(/\.+$/, "")
    .trim();
  if (
    !words ||
    /^(?:kar do|it|this|that|my|the|from|something|anything|whatever|some|food|dinner|lunch|breakfast|meal|cart|now)\b/i.test(
      words,
    )
  )
    return;
  const text = action.filters.text;
  if (text && words.toLowerCase().includes(text.toLowerCase()) && !/dal makhni/i.test(words)) return text;
  if (words.length <= 100) return words;
}

export function canonicalDish(text: string) {
  return text.replace(/\bdal makhni\b/gi, "Dal Makhani");
}

export function choice(message: string, draft?: Draft) {
  if (draft?.stage !== "choose") return;
  // Accept a name only when it identifies exactly one of the displayed IDs.
  const names = draft.optionNames?.map(normalize);
  const label = normalize(message);
  const indexByName = names?.indexOf(label) ?? -1;
  if (indexByName >= 0 && indexByName === names?.lastIndexOf(label)) return draft.options[indexByName];
  const match =
    /^(?:(?:add|order|choose|pick|take|go with|i want) )?(?:the )?(?:option )?(D\d{4}|[1-5]|first|second|third|fourth|fifth)(?: one)?(?: please)?[.! ]*$/i.exec(
      message,
    );
  if (!match) return;
  const value = match[1].toLowerCase();
  if (value.startsWith("d")) return draft.options.find((id) => id === value.toUpperCase());
  const index = Number(value) || ["", "first", "second", "third", "fourth", "fifth"].indexOf(value);
  return draft.options[index - 1];
}

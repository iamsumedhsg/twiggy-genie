import type { Action } from "./contracts";
import type { Draft } from "./state";

export type Exchange = { user: string; genie: string };

// Keep the four exchanges in order. Do not forward tool traces, consent tokens,
// order UUIDs or the address line of a server-generated checkout preview.
export function dialogue(turns: Exchange[]) {
  return turns.slice(-4).map(({ user, genie }) => ({
    user,
    genie: genie
      .replace(/^.* · \d+ min$/gm, "[delivery summary]")
      .replace(/\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/gi, "[order]")
      .slice(0, 1200),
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
  const saved = normalize(profile.address + " " + profile.city);
  return (" " + saved + " ").includes(" " + requested + " ") || normalize(profile.address) === requested;
}

export function destination(message: string, proposed: string | null) {
  const direct =
    /\b(?:deliver(?:ed|y)?(?: it)? to|send (?:it )?to|drop (?:it )?at)\s+(.+?)(?=\s+(?:under|below|within|in \d+|and |with |before |for ₹)|[.!?]*$)/iu.exec(
      message,
    );
  if (direct) return direct[1].trim();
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
    /^(?:it|this|that|my|the|from|something|anything|whatever|some|food|dinner|lunch|breakfast|meal|cart|now)\b/i.test(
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

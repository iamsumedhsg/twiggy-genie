const words = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const hindi = ["", "ek", "do", "teen", "chaar", "paanch"];
const digits = "[1-9]\\d{0,3}";
const englishCount = "(" + [...words.slice(1), digits].join("|") + ")";
const hindiCount = "(" + [...hindi.slice(1), digits].join("|") + ")";
const number = "(" + [...words.slice(1), ...hindi.slice(1), digits].join("|") + ")";
const value = (word: string) => Math.max(words.indexOf(word), hindi.indexOf(word), Number(word) || 0);

// Only complete commands qualify. Never strip a trailing restriction or negation.
export function relativeQuantity(message: string) {
  const text = message.toLowerCase().trim().replace(/\s+/g, " ").replace(/[.!]+$/, "")
    .replace(/^please /, "").replace(/ please$/, "");
  if (/^(?:add )?another one$/.test(text)) return 1;
  const up = new RegExp("^(?:add |give me |i want |i need )?" + englishCount + " more(?: of (?:it|these|those))?$").exec(text)
    ?? new RegExp("^(?:increase|raise)(?: it| the quantity)? by " + englishCount + "$").exec(text)
    ?? new RegExp("^" + hindiCount + " aur(?: kar do| karo| de do)?$").exec(text)
    ?? new RegExp("^aur " + hindiCount + "(?: kar do| de do)?$").exec(text);
  if (up) return value(up[1]);
  const down = new RegExp("^" + englishCount + " (?:less|fewer)$").exec(text)
    ?? new RegExp("^" + hindiCount + " (?:kam|hata)(?: kar do| karo| do)?$").exec(text)
    ?? new RegExp("^(?:remove|take off|(?:reduce|decrease)(?: it| the quantity)? by) " + englishCount + "$").exec(text);
  if (down) return -value(down[1]);
}

const nouns = "(?:options?|choices?|dishes|alternatives?|suggestions?|recommendations?|ideas?|items?)";
const range = number + "(?: *(?:-|–|to|or|ya) *" + number + ")?";
const limit = (low: string, high?: string) => Math.min(5, Math.max(value(low), high ? value(high) : 0));

// For qualified requests, adjust only the display count after normal interpretation.
export function requestedCount(message: string) {
  const match = new RegExp("\\b" + range + " (?:(?:more|other|different|sweet|spicy|vegetarian|veg|cheap|mild|cheaper|milder) ){0,3}" +
    "(?:" + nouns + "|desserts|sweets)\\b", "i").exec(message.toLowerCase());
  if (match) return limit(match[1], match[2]);
}

export function optionRequest(message: string) {
  const text = message.toLowerCase().trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "")
    .replace(/^please /, "").replace(/^(?:show|give|suggest|find)(?: me)? /, "").replace(/ please$/, "");
  const match = new RegExp("^(?:" + range + " |something |anything |a |kuch )?" +
    "(?:(more|other|different|aur) )?(?:(cheaper|less expensive|sasta|milder|less spicy|kam teekha)(?: |$))?" +
    "(" + nouns + "|ones?)?$").exec(text);
  if (!match) return;
  const [, amount, high, extra, adjective, noun] = match;
  if (!adjective && (!amount || !noun)) return;
  const comparison = !adjective ? undefined : /milder|less spicy|kam teekha/.test(adjective) ? "milder" : "cheaper";
  return { comparison, count: amount ? limit(amount, high) : noun === "one" ? 1 : 3,
    another: !!(extra || adjective || noun?.startsWith("alternative")) };
}

import { conversationalText, quoteComparison, type QuotedBasket } from "./compound";
import type { ChatCard } from "./cards";

export type MenuRows = Extract<ChatCard, {kind:"menu"}>["dishes"];
type Row = MenuRows[number];

const aspects = [
  { match: /^(cheaper|cheapest|less expensive|sasta|sasti)$/, label: ["Lowest price", "Sabse sasta"], score: (d: Row) => d.price },
  { match: /^(faster|fastest|quickest|sooner|jaldi)$/, label: ["Shortest ETA", "Sabse jaldi"], score: (d: Row) => Math.ceil(d.eta) },
  { match: /^(milder|mildest|less spicy|least spicy|kam teekha)$/, label: ["Mildest", "Sabse kam teekha"], score: (d: Row) => d.spice_level },
  { match: /^(spicier|spiciest|more spicy|zyada teekha|teekha)$/, label: ["Spiciest", "Sabse teekha"], score: (d: Row) => -d.spice_level },
  { match: /^(?:(?:better|highest|best) (?:rated|rating)|best|achha)$/, label: ["Highest rating", "Sabse achhi rating"], score: (d: Row) => -d.rating },
];

const positions = [["first","pehla","pehle"], ["second","dusra","doosra"], ["third","teesra"], ["fourth","chautha"], ["fifth","paanchva"]];
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

// Only complete, read-only questions can bypass restriction extraction.
export function dishAnswer(message: string, rows: MenuRows, awaitingDish = false,
  quote?: QuotedBasket) {
  let text = normalize(message).replace(/[?!.]+$/, "");
  const questionText = conversationalText(message).replace(/^(?:but )?(?:don't|do not) add anything[., ]+/, "");
  if (/^which(?: dish| one| option)? is (?:the )?cheapest(?: and what(?:'s| is) the eta)?$/.test(questionText)) {
    if (quote?.items.length) return {language:"English" as const, text:quoteComparison(quote), clarify:false};
    text = "which is cheapest";
  }
  if (/^(?:inme se )?sabse sasta kaunsa hai(?: aur kitni der mein aayega)?$/.test(questionText))
    text = "kaunsa sabse sasta hai";
  const hi = /\b(kaun|kaunsa|konsa|hai|karo|kyu|kyun|batao|jaldi|sasta|pehla|dusra|wala)\b/.test(text);
  const language = hi ? "Hinglish" as const : "English" as const;
  const reply = (text: string, clarify = false) => ({language, text, clarify});
  const target = (ref: string) => {
    const word = ref.replace(/^(?:the |option |dish |#)/, "").replace(/ (?:one|option|dish|wala)$/, "");
    const index = positions.findIndex((names,i) => names.includes(word) || word === String(i+1));
    if (index >= 0) return rows.slice(index,index+1);
    if (/^d\d{4}$/.test(ref)) return rows.filter(d => d.id.toLowerCase() === ref);
    if (/^(this|that|it|this one|that one|yeh|ye)$/.test(ref)) return rows;
    const named = rows.filter(d => normalize(d.name) === ref);
    return named.length ? named : undefined;
  };
  const facts = (d: Row) => d.name + " (" + d.id + ") · " + d.restaurant + " · ₹" + d.price +
    " · ETA " + Math.ceil(d.eta) + " min · Spice " + d.spice_level + "/5 · ★ " + d.rating;
  const clarify = () => rows.length
    ? reply(hi ? "Kaunsi dish? Option number ya ID batao." : "Which dish do you mean? Send its option number or ID.", true)
    : reply(hi ? "Abhi koi dish nahi dikhayi hai." : "I don't have a displayed dish to explain yet.");
  const prefix = hi ? "Dikhaye gaye options mein" : "Among the options shown";
  const explain = text.match(/^(?:explain|tell me about|why(?: did you (?:pick|suggest|recommend))?|details (?:on|for)|kyun|kyu) (.+)$/)
    ?? text.match(/^(.+) (?:kyun|kyu|ke baare mein batao)$/);
  const matches = explain ? target(explain[1]) : awaitingDish ? target(text) : undefined;
  if (matches) {
    if (matches.length !== 1) return clarify();
    const dish = matches[0];
    const strengths = rows.length > 1 ? aspects.filter(a => rows.every(d => d === dish || a.score(dish) < a.score(d)))
      .map(a => a.label[Number(hi)]) : [];
    return reply(facts(dish) + (strengths.length ? "\n" + prefix + " · " + strengths.join(" · ") : ""));
  }

  const question = text.match(/^which(?: one| dish| option)? (?:is |has |arrives |comes )(?:the )?(.+)$/)
    ?? text.match(/^(?:kaun sa|kaunsa|konsa) (?:sabse )?(.+?)(?: hai| aayega)?$/);
  const aspect = question && aspects.find(a => a.match.test(question[1]));
  let dishes = rows;
  if (/^compare (?:the )?first (?:two|2)(?: dishes| options)?$/.test(text)) dishes = rows.slice(0, 2);
  else if (!aspect && !/^(?:compare(?: them| both| these| these dishes| the options| karo)?|what(?:'s| is) the difference|kya farak hai)$/.test(text)) {
    const pair = text.match(/^compare (.+?) (?:and|with|vs) (.+)$/) ?? text.match(/^(.+?) vs (.+)$/);
    if (!pair) return;
    const left = target(pair[1]), right = target(pair[2]);
    if (!left || !right) return;
    if (left.length !== 1 || right.length !== 1 || left[0] === right[0]) return clarify();
    dishes = [left[0], right[0]];
  }
  if (dishes.length < 2) return reply(hi ? "Compare karne ke liye do options chahiye." : "I need at least two displayed dishes to compare.");
  let heading = prefix;
  if (aspect) {
    const best = Math.min(...dishes.map(aspect.score));
    const winners = dishes.filter(d => aspect.score(d) === best);
    heading += " · " + aspect.label[Number(hi)] + " — " + winners.map(d => d.name + " (" + d.id + ")").join(hi ? " aur " : " and ");
  }
  return reply([heading, ...dishes.map(facts)].join("\n"));
}

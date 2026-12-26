import type { State } from "./state";

const hindi = new Set("aaj thand hai ho rahi garam kuch nhi nahi aur mujhe baarish baaris garmi kaise kya tum namaste shukriya dhanyavaad batao yaar haan chahiye mein karo toh".split(" "));
const english = new Set("i my please want show me would like how are you tell thanks thank suggest something instead maybe later".split(" "));
export function languageFor(input: string, prior: State["language"] = "English") {
  const words = input.toLowerCase().split(/[^a-z]+/);
  if (/\p{Script=Devanagari}/u.test(input) || words.some(word => hindi.has(word))) return "Hinglish";
  return words.some(word => english.has(word)) ? "English" : prior;
}

// Match entire social utterances. A greeting followed by a request, a
// pronoun, an amount, an answer to a question or unknown text stays with Muse.
const social = [
  /^(?:(?:aaj|yaha|yahan|bahar|yaar|bhai|abhi|bahut|bohot|tez) )*ba+ri+sh? ho ra+h?i+ (?:hai|h|he)(?: yaar| bhai)?$/,
  /^(?:आज )?बारिश हो रही है$/,
  /^(?:it(?:'s| is) (?:raining|pouring|sunny|cold|hot)|it rains a lot)(?: outside| here| today| right now)?$/,
  /^(?:aaj )?(?:mausam (?:accha|achha|badhiya|mast) hai|(?:bahut |bohot )?(?:garmi|thand) (?:hai|ho rahi hai|lag rahi hai))$/,
  /^(hi+|hey+|hello+|yo|hola|namaste|namaskar|good (morning|afternoon|evening|night))( there| genie| twiggy| dost| bro)?$/,
  /^(how (are you( doing)?( today)?|are things|have you been|is it going|was your day)|how's (it going|your day)|what'?s up|sup|kaise ho|kya haal hai|sab badhiya)( genie| dost| bro)?$/,
  /^(how do you do|what are you doing|can you tell me a joke|tell me about yourself|are you there|good to see you|i('m| am) doing well|have a (nice|great) day|kya kar rahe ho|नमस्ते|कैसे हो|धन्यवाद)$/,
  /^(thank(s| you)( so much| a lot)?|shukriya|dhanyavaad|bye|goodbye|see you( later)?|nice to meet you|you're welcome|you are awesome|love you)( genie)?$/,
  /^(who are you|what'?s your name|what is your name|tum kaun ho|tell me (a joke|a fun fact|a story|something funny)|make me laugh|joke sunao|i('m| am) (bored|happy|sad|tired|lonely)|let's chat|can we chat|let's talk|tell me something interesting|how about a joke|what's your favorite colo(u)?r|haha+|lol)$/,
  /^(👋|😊|😂|🙏|❤️)$/,
];
export function routeChat(input: string, previous: Pick<State, "version">) {
  const text = input.normalize("NFKC").toLowerCase().replace(/[’]/g, "'")
    .replace(/[,.!?\s]+/g, " ").trim();
  const rest = text.replace(/^(hi+|hey+|hello+|namaste)( genie)? /, "");
  // A commerce turn records a cart version (including zero). Small talk
  // preserves it, so a joke cannot hide a possible commerce follow-up.
  if (/^(aur batao|kya chal raha hai|i('m| am) (good|fine))$/.test(rest)) {
    return previous.version === undefined ? "groq" : "muse";
  }
  return social.some(pattern => pattern.test(text) || pattern.test(rest)) ? "groq" : "muse";
}

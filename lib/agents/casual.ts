import { checkProvider } from "./provider-error";
import "server-only";
import { z } from "zod";
import { commerce } from "../commerce";
import { database } from "../db";
import { dialogue, type Exchange } from "./receipt";
import type { State } from "./state";
import { socialPrompt, socialStream } from "./dialogue";

const chunk = z.object({
  error: z.never().optional(),
  choices: z.array(z.object({
    finish_reason: z.literal("stop").nullish(),
    delta: z.object({
      content: z.string().nullish(),
      tool_calls: z.null().optional(),
      function_call: z.null().optional(),
    }),
  })).max(1),
});

// Both conversational providers see the same limited, read-only cart snapshot.
export async function conversationContext(owner: string, history: Exchange[], previous?: State) {
  const { items, total, cart } = await commerce(database(), owner, { action: "view" });
  if (!items) throw Error("Missing cart");
  const [profile] = await database()<{city:string; diet:string; allergens:string[]; budget:number}[]>`SELECT city, diet, allergens, budget FROM profiles WHERE owner=${owner}`;
  return sharedContext(history, previous, cart, items, total, profile);
}

export function sharedContext(history: Exchange[], previous: State | undefined,
  cart: {version: number; rules: unknown}, items: {id:string; name:string; quantity:number; price:number}[],
  total: number, profile: {city:string; diet:string; allergens:string[]; budget:number}) {
  const { city, diet, allergens, budget } = profile;
  return { preferences: {city, diet, allergens, budget},
    selected: previous?.version === cart.version ? previous.selected : [],
    history: dialogue(history), people: previous?.people, likes: previous?.likes, tone: previous?.tone,
    recommendation: previous?.recommendation, cart: {rules: cart.rules,
    items: items.map(({ id, name, quantity, price }) => ({ id, name, quantity, price })), total,
  }};
}

// No MCP client, tool declarations, action parser, or writable state here.
export async function casualReply(owner: string, message: string, history: Exchange[], language: NonNullable<State["language"]>, signal: AbortSignal,
  emit: (part: string) => void, state: State) {
  const { GROQ_API_KEY: key, GROQ_BASE_URL: base, GROQ_MODEL: model } = process.env;
  if (!key || !base || !model) throw Error("Missing casual chat configuration");
  const context = await conversationContext(owner, history, state);
  const response = await fetch(base.replace(/\/+$/, "") + "/chat/completions", {
    method: "POST", redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model, stream: true, max_completion_tokens: 512, reasoning_effort: "low",
      messages: [
        { role: "system", content: socialPrompt(language) },
        { role: "user", content: JSON.stringify({ context, message }) },
      ],
    }),
  });
  checkProvider(response);
  if (!response.ok || !response.body) throw Error("Casual provider unavailable");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const stream = socialStream(language, emit, message, history.slice(-4).map(turn => turn.genie));
  let buffer = "", text = "", finished = false, size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if ((size += value.length) > 128000) throw Error("Oversized stream");
      const lines = (buffer + value).split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") {
          if (!finished || !text.trim()) throw Error("Incomplete reply");
          return stream.finish();
        }
        const choice = chunk.parse(JSON.parse(data)).choices[0];
        if (!choice) continue;
        if (finished) throw Error("Trailing response");
        const part = choice.delta.content;
        if (part) {
          text += part;
          if (text.length > 2000) throw Error("Reply too long");
          stream.push(part);
        }
        finished = choice.finish_reason === "stop";
      }
    }
    throw Error("Interrupted reply");
  } finally {
    await reader.cancel();
  }
}

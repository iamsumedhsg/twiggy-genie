import { expect, test } from "@playwright/test";
import { needsSafetyReview, parseDecision, routeChat } from "../lib/agents/router";
import { decode } from "../lib/agents/protocol";
import { namedQuantity, resolveAnswer, socialStream } from "../lib/agents/dialogue";
import { readState } from "../lib/agents/state";

test("the classifier can only return one of four intents and a language", () => {
  const result = (content: unknown, more = {}) => ({
    choices: [{finish_reason: "stop", message: {content: JSON.stringify(content), ...more}}],
  });
  for (const intent of ["food", "shopping", "casual", "ambiguous"]) {
    const value = {intent, language: "Hinglish", answer: "other"};
    expect(parseDecision(result(value))).toEqual(value);
  }
  const valid = {intent: "shopping", language: "English", answer: "other"};
  expect(() => parseDecision(result({...valid, intent: "place_order"}))).toThrow();
  expect(() => parseDecision(result({...valid, confirmation: "yes"}))).toThrow();
  expect(() => parseDecision(result(valid, {tool_calls: [{}]}))).toThrow();
  expect(() => parseDecision({choices: []})).toThrow();
});

test("standalone Hinglish invitations search while cravings stay conversational", async () => {
  const route = (message: string) => routeChat(message, readState(null), [], AbortSignal.abort());
  for (const input of ["toh kuch chatpata ho jaye", "Kuch meetha ho jaaye?"])
    expect(await route(input)).toEqual({intent: "shopping", language: "Hinglish", resolution: "search"});
  for (const input of ["kuch garam khaane ka mann hai", "kuch thanda peene ka man hai"])
    expect(await route(input)).toEqual({intent: "food", language: "Hinglish", resolution: "normal"});
  expect(await route("kuch chatpata ho jaye but no peanuts")).toMatchObject({resolution: "normal", intent: "shopping"});
});

test("affirmatives only accept the current search offer and cannot imply checkout", () => {
  const base = readState(null);
  for (const expecting of ["none", "choice", "search", "suggestion", "clarification", "checkout", "second"] as const) {
    const state = readState({...base, dialogue: {topic: "a snack", expecting}});
    expect(resolveAnswer(state, "accept") === "search").toBe(expecting === "search");
  }
  expect(resolveAnswer({...base, offeredSearch: true, pending: {version: 0, confirmation: "secret"}}, "accept")).toBe("normal");
  const names = new Set(["pav bhaji"]);
  expect(namedQuantity("ek Pav Bhaji", names)).toEqual({quantity: 1, name: "pav bhaji"});
  for (const input of ["don't add ek pav bhaji", "ek pav bhaji?", "one other", "0 pav bhaji"])
    expect(namedQuantity(input, names)).toBeUndefined();
});

test("diet and allergy statements always receive server review", () => {
  for (const message of ["Hi, no peanuts", "I am vegetarian", "I am allergic to sesame", "no soy"])
    expect(needsSafetyReview(message), message).toBe(true);
  expect(needsSafetyReview("aaj badi garmi hai")).toBe(false);
});

test("the social stream never emits or saves a trailing check-in", () => {
  for (const line of ["I'm good too, thanks! What about you?", "Sahi hai! Kaise ho aaj?", "Mast. Mast."]) {
    const parts: string[] = [];
    const stream = socialStream("Hinglish", part => parts.push(part));
    for (const token of line) stream.push(token);
    expect(stream.finish()).toBe(line.split(/(?<=[.!]) /)[0]);
    expect(parts.join("")).toBe(line.split(/(?<=[.!]) /)[0]);
  }
});
test("a repeated finish cannot append content or another tool call", async () => {
  for (const delta of [{content: "yes"}, {tool_calls: [{index: 0, function: {arguments: "{}"}}]}]) {
    const event = (delta: object) => "data: " + JSON.stringify({
      choices: [{ index: 0, finish_reason: "tool_calls", delta }],
    }) + "\n\n";
    const stream = new Response(event({}) + event(delta) + "data: [DONE]\n\n");
    await expect(decode("plan_action_v1", stream)).rejects.toThrow("unexpected response");
  }
});

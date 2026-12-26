import { expect, test } from "@playwright/test";
import { needsSafetyReview, parseDecision } from "../lib/agents/router";
import { decode } from "../lib/agents/protocol";

test("the classifier can only return one of four intents and a language", () => {
  const result = (content: unknown, more = {}) => ({
    choices: [{finish_reason: "stop", message: {content: JSON.stringify(content), ...more}}],
  });
  for (const intent of ["food", "shopping", "casual", "ambiguous"]) {
    const value = {intent, language: "Hinglish"};
    expect(parseDecision(result(value))).toEqual(value);
  }
  const valid = {intent: "shopping", language: "English"};
  expect(() => parseDecision(result({...valid, intent: "place_order"}))).toThrow();
  expect(() => parseDecision(result({...valid, confirmation: "yes"}))).toThrow();
  expect(() => parseDecision(result(valid, {tool_calls: [{}]}))).toThrow();
  expect(() => parseDecision({choices: []})).toThrow();
});

test("diet and allergy statements always receive server review", () => {
  for (const message of ["Hi, no peanuts", "I am vegetarian", "I am allergic to sesame", "no soy"])
    expect(needsSafetyReview(message), message).toBe(true);
  expect(needsSafetyReview("aaj badi garmi hai")).toBe(false);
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

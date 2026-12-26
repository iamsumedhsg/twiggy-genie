import { expect, test } from "@playwright/test";
import { routeChat } from "../lib/agents/router";
import { decode } from "../lib/agents/protocol";

test("weather comments stay social unless mixed with a request", () => {
  for (const message of ["baaris ho rahi hai", "Baarish ho rahi hai!", "it's raining", "आज बारिश हो रही है"])
    expect(routeChat(message, {})).toBe("groq");
  for (const message of ["baarish ho rahi hai, pakode chahiye", "it's raining, track it", "kuch chatpata"])
    expect(routeChat(message, {})).toBe("muse");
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

test("only clear social turns go to Groq during commerce", () => {
  for (const message of ["Hello, Genie!", "नमस्ते", "How about a joke?", "Thanks!", "Let's talk"]) {
    expect(routeChat(message, { version: 1 }), message).toBe("groq");
  }
  for (const message of ["Hey, I'm hungry", "thanks, track it", "Hi, no peanuts", "Make it two",
    "the second one", "less spicy", "हाँ", "yes", "maybe", "???", "Tell me a joke and order pizza"]) {
    expect(routeChat(message, {}), message).toBe("muse");
    expect(routeChat(message, { version: 1 }), message).toBe("muse");
  }
});

test("possible replies to commerce stay with Muse even at cart version zero", () => {
  for (const message of ["Aur batao", "Hey Genie, kya chal raha hai?", "I’m good"]) {
    expect(routeChat(message, {}), message).toBe("groq");
    expect(routeChat(message, { version: 0 }), message).toBe("muse");
  }
});

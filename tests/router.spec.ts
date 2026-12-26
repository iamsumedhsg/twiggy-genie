import { expect, test } from "@playwright/test";
import { routeChat } from "../lib/agents/router";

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

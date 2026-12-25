import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

// Simulate browser events only. Chat, MCP, the cart and consent use the running app.
function speechEvents() {
  class Mic {
    onresult?: (e: object) => void;
    onend?: () => void;
    onerror?: (e: { error: string }) => void;
    start() {
      mics.push(this);
    }
    abort() {
      state.aborts++;
      this.onend?.();
    }
  }
  const mics: Mic[] = [];
  const state = {
    aborts: 0,
    cancelled: 0,
    played: [] as string[],
    emit(value: string, final: boolean, index = -1) {
      mics.at(index)!.onresult?.({ results: [{ 0: { transcript: value }, isFinal: final }] });
    },
    end(index = -1) {
      mics.at(index)!.onend?.();
    },
    fail(error: string) {
      mics.at(-1)!.onerror?.({ error });
    },
    count() {
      return mics.length;
    },
  };
  Object.defineProperties(window, {
    eventsForVoice: { value: state },
    SpeechRecognition: { value: sessionStorage.getItem("unsupported") ? undefined : Mic },
    webkitSpeechRecognition: { value: undefined },
    SpeechSynthesisUtterance: {
      value: class {
        constructor(public text: string) {}
      },
    },
    speechSynthesis: {
      value: {
        speak(u: { text: string }) {
          state.played.push(u.text);
        },
        cancel() {
          state.cancelled++;
        },
      },
    },
  });
  return state;
}

declare global {
  interface Window {
    eventsForVoice: ReturnType<typeof speechEvents>;
  }
}

export async function voiceJourney(page: Page, width: number) {
  await page.setViewportSize({ width, height: 850 });
  await page.addInitScript(speechEvents);
  await page.goto("/signup");
  await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
  await page.getByLabel("Password").fill(randomUUID());
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Diet").selectOption("veg");
  await page.getByLabel("Default budget").fill("500");
  await page.getByText("Save profile").click();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const speak = button("Speak"),
    send = button("Send message");
  const input = page.getByLabel("Message", { exact: true });
  const reply = page.locator(".reply");
  const warning = page.locator(".voice").getByRole("alert");
  const headers = { origin: "http://127.0.0.1:3174" };
  const check = async (total: number, orders: number) => {
    const res = await page.request.post("/api/account/commerce", { headers, data: { action: "view" } });
    const state = await res.json();
    expect(state.total).toBe(total);
    expect(state.orders).toHaveLength(orders);
    return state;
  };
  const say = async (message: string, expected: string) => {
    const before = await reply.count();
    await speak.click();
    await page.evaluate((text) => {
      const voice = window.eventsForVoice;
      voice.emit(text, true);
      voice.emit(text, true);
      voice.end();
      voice.end();
    }, message);
    await expect(reply).toHaveCount(before + 1);
    await expect(reply.last()).toContainText(expected);
    await expect(send).toBeEnabled();
    await expect(page.locator(".question").last()).toHaveText(message);
  };
  await expect(speak).toBeEnabled();
  expect(await page.evaluate(() => window.eventsForVoice.count())).toBe(0);
  await input.fill("Show my cart");
  await speak.click();
  await page.evaluate(() => window.eventsForVoice.fail("not-allowed"));
  await expect(warning).toContainText("denied");
  await expect(input).toHaveValue("Show my cart");
  await send.click();
  await expect(reply.last()).toContainText("₹0");
  await speak.click();
  await page.evaluate(() => window.eventsForVoice.end());
  await expect(warning).toContainText("No speech");
  await speak.click();
  await page.evaluate(() => window.eventsForVoice.emit("Yes", false));
  await expect(page.locator(".voice")).toContainText("Listening… Yes");
  await button("Stop listening").click();
  await page.evaluate(() => {
    window.eventsForVoice.emit("Yes", true);
    window.eventsForVoice.end();
  });
  await expect(reply).toHaveCount(1);

  const add = async () => {
    await page.getByLabel("Dish name or ID").fill("D2114");
    await button("Search menu").click();
    await button("Add D2114").click();
    await expect(page.locator(".total")).toContainText("₹272");
  };
  await add();
  // An unseen preview in another tab after recording begins cannot grant consent.
  await speak.click();
  await page.evaluate(() => window.eventsForVoice.emit("Yes", false));
  const remote = await page.request.post("/api/genie", {
    headers,
    data: { id: randomUUID(), message: "Preview my cart" },
  });
  expect(await remote.text()).toContain('"shown"');
  await expect(page.locator(".review")).toContainText("272", { timeout: 10000 });
  await page.evaluate(() => {
    window.eventsForVoice.emit("Yes", true);
    window.eventsForVoice.end();
  });
  await expect(reply.last()).toContainText("fresh preview");
  await check(272, 0);

  const auto = page.getByLabel("Read replies aloud");
  await auto.check();
  await say("Preview my cart", "Reply yes");
  await expect(speak).toBeDisabled();
  expect(await page.evaluate(() => window.eventsForVoice.played.at(-1))).toBe(
    await reply.last().textContent(),
  );
  await button("Stop playback").click();
  await auto.uncheck();
  await check(272, 0);
  await speak.click();
  await page.evaluate(() => {
    const mic = window.eventsForVoice;
    mic.emit("Yes", true);
    mic.emit("No", true);
    mic.end();
  });
  await expect(warning).toContainText("Nothing was sent");
  await check(272, 0);
  await say("Yes.", "PLACED");
  await check(0, 1);
  await add();
  await page.getByLabel("Quantity").fill("8");
  await button("Update").click();
  await expect(page.locator(".total")).toContainText("2176");
  await say("Preview my cart", "Over your default");
  await say("Yes", "second time");
  await page.evaluate(() => {
    window.eventsForVoice.emit("Yes", true);
    window.eventsForVoice.end();
  });
  expect((await check(2176, 1)).pending.challenge).toBeTruthy();
  await say("No.", "dismissed");
  expect((await check(2176, 1)).pending).toBeNull();
  await say("Preview my cart", "2176");
  await say("Yes", "second time");
  await check(2176, 1);
  await say("Yes", "PLACED");
  await check(0, 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await button("Play reply").click();
  await expect(button("Stop playback")).toBeVisible();
  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await expect(page).toHaveURL(/profile$/);
  expect(await page.evaluate(() => window.eventsForVoice.cancelled)).toBeGreaterThanOrEqual(2);
  await page.evaluate(() => sessionStorage.setItem("unsupported", "true"));
  await page.goto("/genie");
  await expect(page.locator(".voice")).toContainText("Voice input unavailable");
  await input.fill("Show my cart");
  await send.click();
  await expect(reply.last()).toContainText("₹0");
}

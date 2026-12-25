// Explicit live check. Only generated test WAVs are passed to Edge recognition.
// The browser microphone is denied. Neither transcripts nor replies are mocked.
import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const baseURL = "https://twiggy-genie-iota-tawny.vercel.app";
const samples = new Map(
  ["Yes", "No", "Preview my order"].map((phrase) => [
    phrase,
    readFileSync(join(process.argv[2], phrase + ".wav")).toString("base64"),
  ]),
);
const check = expect.configure({ timeout: 45000 });
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--deny-permission-prompts", "--use-fake-device-for-media-stream"],
});
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ baseURL, viewport: { width, height: 900 }, permissions: [] });
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.goto("/signup");
    await page.getByLabel("Email address").fill(randomUUID() + "@example.org");
    await page.getByLabel("Password").fill(randomUUID());
    await button("Create account").click();
    await page.getByLabel("Diet").selectOption("veg");
    await page.getByLabel("Default budget").fill("500");
    await page.getByText("Save profile").click();
    await check(button("Speak")).toBeEnabled();
    const view = async (total, orders) => {
      const state = await (
        await page.request.post("/api/account/commerce", {
          headers: { origin: baseURL },
          data: { action: "view" },
        })
      ).json();
      expect(state.total).toBe(total);
      expect(state.orders).toHaveLength(orders);
      return state;
    };
    const add = async () => {
      await page.getByLabel("Dish name or ID").fill("D2114");
      await button("Search menu").click();
      await button("Add D2114").click();
      await check(page.locator(".total")).toContainText("272");
    };
    await page.getByLabel("Speech language").selectOption("en-US");
    await page.evaluate(() => {
      const Voice = window.SpeechRecognition ?? window.webkitSpeechRecognition;
      const start = Voice.prototype.start;
      Voice.prototype.start = function () {
        const { audio, source, dest } = window.testAudio;
        window.testAudio = undefined;
        this.addEventListener("end", () => audio.close(), { once: true });
        start.call(this, dest.stream.getAudioTracks()[0]);
        source.start(audio.currentTime + 0.65);
      };
    });
    async function say(phrase, expected) {
      const replies = page.locator(".reply");
      const count = await replies.count();
      await page.evaluate(async (wav) => {
        const audio = new AudioContext({ sampleRate: 16000 });
        await audio.resume();
        const source = audio.createBufferSource();
        source.buffer = await audio.decodeAudioData(
          Uint8Array.from(atob(wav), (c) => c.charCodeAt(0)).buffer,
        );
        const dest = audio.createMediaStreamDestination();
        dest.channelCount = 1;
        source.connect(dest);
        window.testAudio = { audio, source, dest };
      }, samples.get(phrase));
      await button("Speak").click();
      await check(page.locator(".question").nth(count).or(page.locator(".voice [role=alert]"))).toBeVisible();
      const result = await page
        .locator(".question")
        .nth(count)
        .or(page.locator(".voice [role=alert]"))
        .innerText();
      console.log(width, phrase, "heard", result);
      expect(result.replace(/[.!]$/, "").toLowerCase()).toBe(phrase.toLowerCase());
      await check(button("Send message")).toBeEnabled();
      await check(replies).toHaveCount(count + 1);
      console.log(width, await replies.last().innerText());
      await check(replies.last()).toContainText(expected);
    }
    await add();
    await say("Yes", "fresh preview");
    await view(272, 0);
    await button("Play reply").click();
    await check(button("Stop playback")).toBeVisible();
    await check(button("Speak")).toBeDisabled();
    await check(button("Play reply")).toBeVisible();
    await check(page.locator(".voice [role=alert]")).toHaveCount(0);
    await say("Preview my order", "272");
    await check(page.locator(".review")).toContainText("272");
    await view(272, 0);
    await say("Yes", "PLACED");
    const order = (await view(0, 1)).orders[0].id;
    await add();
    await page.getByLabel("Quantity").fill("8");
    await button("Update").click();
    await check(page.locator(".total")).toContainText("2176");
    await say("Preview my order", "Over your default");
    await view(2176, 1);
    await say("Yes", "second time");
    expect((await view(2176, 1)).pending.challenge).toBeTruthy();
    await say("No", "dismissed");
    await page.reload();
    await check(page.locator(".total")).toContainText("2176");
    const after = await view(2176, 1);
    expect(after.orders[0].id).toBe(order);
    expect(after.pending).toBeNull();
    console.log(width, "one order", order, "declined cart", after.total);
    await page.close();
  }
} finally {
  await browser.close();
}

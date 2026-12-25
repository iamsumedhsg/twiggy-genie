import { defineConfig } from "@playwright/test";

const live = process.env.TWIGGY_LIVE_SMOKE === "1";

export default defineConfig({
  testDir: "./tests",
  testMatch: live ? "production.spec.ts" : "**/!(production).spec.ts",
  timeout: live ? 120000 : 30000,
  expect: { timeout: live ? 20000 : 5000 },
  use: {
    baseURL: live ? "https://twiggy-genie-hd-anna.vercel.app" : "http://127.0.0.1:3174",
    channel: process.env.BROWSER_CHANNEL,
  },
  webServer: live ? undefined : {
    command: "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3174",
    url: "http://127.0.0.1:3174/login",
  },
});

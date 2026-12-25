import { defineConfig } from "@playwright/test";

const live = process.env.TWIGGY_LIVE_SMOKE === "1";

export default defineConfig({
  testDir: "./tests",
  projects: live ? [390, 1440].map(width => ({
    name: String(width), use: { viewport: { width, height: 900 } },
  })) : undefined,
  testMatch: live ? ["production.spec.ts","mcp.spec.ts"] : "**/!(production).spec.ts",
  workers: live ? 2 : 1,
  timeout: live ? 120000 : 30000,
  expect: { timeout: live ? 20000 : 5000 },
  use: {
    baseURL: live ? "https://twiggy-genie-iota-tawny.vercel.app" : "http://127.0.0.1:3174",
    channel: process.env.BROWSER_CHANNEL,
  },
  webServer: live ? undefined : {
    command: "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3174",
    url: "http://127.0.0.1:3174/login",
  },
});

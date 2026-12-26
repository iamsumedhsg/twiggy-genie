import { defineConfig } from "@playwright/test";

if (process.env.npm_lifecycle_event === "test:production") {
  process.env.TWIGGY_LIVE_SMOKE = "1";
}
const live = process.env.TWIGGY_LIVE_SMOKE === "1";

export default defineConfig({
  snapshotPathTemplate: "{testDir}/{testFilePath}-snapshots/{arg}{ext}",
  testDir: "./tests",
  projects: live
    ? [390, 1440].map((width) => ({
        name: String(width),
        use: { viewport: { width, height: 900 } },
      }))
    : undefined,
  testMatch: live
    ? ["production.spec.ts", "mcp.spec.ts", "receipt-live.spec.ts"]
    : "**/!(production|receipt-live).spec.ts",
  workers: live ? 2 : 1,
  timeout: live ? 120000 : 30000,
  expect: { timeout: live ? 20000 : 5000 },
  use: {
    baseURL: live ? "https://twiggy-genie-iota-tawny.vercel.app" : "http://127.0.0.1:3174",
    channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined),
  },
  webServer: live
    ? undefined
    : {
        env: {
          AICREDITS_BASE_URL: "http://127.0.0.1:3176/v1",
          AICREDITS_API_KEY: "fixture",
          AICREDITS_MODEL: "fixture",
          AICREDITS_EXTRACT_MODEL: "fixture-mini",
          AICREDITS_EXTRACT_INPUT_INR: "1",
          AICREDITS_EXTRACT_OUTPUT_INR: "1",
          AICREDITS_CAP_INR: "10",
          AICREDITS_INPUT_INR: "1",
          AICREDITS_OUTPUT_INR: "1",
        },
        command: "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3174",
        url: "http://127.0.0.1:3174/login",
      },
});

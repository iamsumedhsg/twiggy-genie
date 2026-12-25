import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: { baseURL: "http://127.0.0.1:3174", channel: process.env.BROWSER_CHANNEL },
  webServer: {
    command: "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3174",
    url: "http://127.0.0.1:3174/login",
  },
});

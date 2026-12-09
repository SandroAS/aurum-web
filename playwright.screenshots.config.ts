import { defineConfig } from "@playwright/test";

/**
 * `npm run screenshots` — logs in as each persona and captures the README
 * gallery into docs/screenshots/*.png. Targets an already running app:
 * BASE_URL (default http://localhost:3000), real API or mock mode.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: ["screenshots.spec.ts"],
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: "light",
    contextOptions: { reducedMotion: "reduce" },
  },
});

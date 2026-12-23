import { defineConfig } from "@playwright/test";

// End-to-end tests drive the real editor in a browser (CLAUDE.md: Playwright).
// They use Playwright's own Chromium (install once: npx playwright install chromium).
// Set HORSE_BROWSER to the path of another Chromium-based browser to use that instead.
const BROWSER = process.env.HORSE_BROWSER;
const URL = `http://localhost:${process.env.HORSE_PORT || 1420}`;

export default defineConfig({
  testDir: "e2e",
  // One worker: every test types into the same app, and key timing matters.
  workers: 1,
  use: {
    baseURL: URL,
    launchOptions: BROWSER ? { executablePath: BROWSER } : {},
  },
  // Starts the dev server for the run, and reuses yours if it's already up.
  webServer: {
    command: "npm run dev",
    url: URL,
    reuseExistingServer: true,
  },
});

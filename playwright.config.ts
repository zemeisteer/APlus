import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests. They need their own database whose name ends in "_e2e" (it is wiped):
 *   createdb aplus_e2e   (or: docker compose exec db createdb -U aplus aplus_e2e)
 *   E2E_DATABASE_URL=postgresql://.../aplus_e2e npm run build && npm run e2e
 */
const port = Number(process.env.E2E_PORT || 3100);
const dbUrl = process.env.E2E_DATABASE_URL || "postgresql://postgres@localhost:5432/aplus_e2e?schema=public";
process.env.E2E_DATABASE_URL = dbUrl;

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "off",
    screenshot: "only-on-failure",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec/ },
    { name: "mobile", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, testMatch: /mobile\.spec/ },
  ],
  webServer: {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}/en`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { DATABASE_URL: dbUrl, COOKIE_SECURE: "false" },
  },
});

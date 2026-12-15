import { defineConfig, devices } from "@playwright/test";
import { E2E_CLICK_SECRET, E2E_PAYME_KEY, E2E_APP_SECRET } from "./e2e/keys";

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
    // The test database is wiped and refilled first: the server must start on the current schema.
    command: `npx tsx scripts/e2e-db.ts && npx next start -p ${port}`,
    url: `http://localhost:${port}/en`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      E2E_DATABASE_URL: dbUrl,
      DATABASE_URL: dbUrl,
      COOKIE_SECURE: "false",
      // Test-only values: the payment handlers and email codes are exercised without real providers.
      MAIL_LOG_ONLY: "true",
      APP_SECRET: E2E_APP_SECRET,
      CLICK_SERVICE_ID: "11111",
      CLICK_MERCHANT_ID: "22222",
      CLICK_SECRET_KEY: E2E_CLICK_SECRET,
      PAYME_MERCHANT_ID: "e2e-merchant",
      PAYME_KEY: E2E_PAYME_KEY,
      PAYME_TEST: "true",
    },
  },
});

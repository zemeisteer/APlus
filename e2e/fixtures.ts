import { test as base } from "@playwright/test";
import { withDb } from "./helpers";

export * from "@playwright/test";

/** Every test starts with empty rate-limit counters: all tests come from one IP. */
export const test = base.extend<{ freshLimits: void }>({
  freshLimits: [
    async ({}, use) => {
      await withDb((c) => c.query(`DELETE FROM "RateLimit"`));
      await use();
    },
    { auto: true },
  ],
});

/** Public forms refuse posts sent sooner than a person could fill them in. */
export const humanPause = (page: import("@playwright/test").Page) => page.waitForTimeout(3_100);

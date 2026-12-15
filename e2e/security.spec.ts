import { test, expect } from "./fixtures";
import { createHmac } from "node:crypto";
import { DEMO_TEACHER, loginStaff, withDb } from "./helpers";
import { E2E_APP_SECRET } from "./keys";

const codeHash = (email: string, code: string) => createHmac("sha256", `email-code:${E2E_APP_SECRET}`).update(`${email}:${code}`).digest("hex");

test("security headers are sent on pages", async ({ request }) => {
  const res = await request.get("/en");
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("SAMEORIGIN");
  expect(h["strict-transport-security"]).toContain("max-age=63072000");
  expect(h["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
  for (const d of ["object-src 'none'", "base-uri 'self'", "frame-ancestors 'self'", "form-action 'self'"]) expect(h["content-security-policy"]).toContain(d);
  expect(h["x-powered-by"]).toBeUndefined();
});

test("an email code stops working after 5 wrong guesses, even the right one", async ({ page }) => {
  const email = `guess${Date.now()}@example.com`;
  // The demo student gets this email, confirmed, so the reset form sends a code.
  await withDb((c) => c.query(`UPDATE "Student" SET email = $1, "emailVerifiedAt" = now() WHERE phone = '998901234567'`, [email]));
  try {
    await page.goto("/en/forgot");
    await page.fill("#fg-email", email);
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(page.locator("#fg-code")).toBeVisible();
    await withDb((c) => c.query(`UPDATE "EmailCode" SET "codeHash" = $1 WHERE email = $2 AND "usedAt" IS NULL`, [codeHash(email, "654321"), email]));
    await page.fill("#fg-pw", "never-saved-9");
    await page.fill("#fg-pw2", "never-saved-9");
    for (let i = 0; i < 5; i++) {
      await page.fill("#fg-code", String(100000 + i));
      await page.getByRole("button", { name: "Save the new password" }).click();
      await expect(page.locator(".err, [role=alert]").first()).toBeVisible();
    }
    // A fresh IP for the last try: the per-IP limit (5 code checks) must not be what stops it.
    await page.setExtraHTTPHeaders({ "x-real-ip": "203.0.113.77" });
    await page.fill("#fg-code", "654321");
    await page.getByRole("button", { name: "Save the new password" }).click();
    await expect(page.locator(".err, [role=alert]").first()).toBeVisible();
    expect(page.url()).not.toMatch(/cabinet/);
    const row = await withDb(async (c) => (await c.query(`SELECT attempts FROM "EmailCode" WHERE email = $1 ORDER BY "createdAt" DESC LIMIT 1`, [email])).rows[0]);
    expect(row.attempts).toBe(5);
  } finally {
    await withDb((c) => c.query(`UPDATE "Student" SET email = NULL, "emailVerifiedAt" = NULL WHERE phone = '998901234567'`));
  }
});

test("codes expire after 3 minutes", async () => {
  const row = await withDb(async (c) => (await c.query(`SELECT "createdAt", "expiresAt" FROM "EmailCode" ORDER BY "createdAt" DESC LIMIT 1`)).rows[0]);
  test.skip(!row, "no code issued in this run");
  expect(new Date(row.expiresAt).getTime() - new Date(row.createdAt).getTime()).toBeLessThanOrEqual(3 * 60_000 + 1000);
});

test("staff sign-in locks an account after 5 tries from one IP, even with the right password", async ({ page }) => {
  for (let i = 0; i < 5; i++) {
    await loginStaff(page, DEMO_TEACHER.email, `wrong-${i}`);
    await expect(page.getByText("Wrong email or password")).toBeVisible();
  }
  await loginStaff(page, DEMO_TEACHER.email, DEMO_TEACHER.password);
  await expect(page.getByText(/Too many attempts/)).toBeVisible();
  expect(page.url()).toMatch(/admin\/login/);
  // The limit is in the shared database, not in one server process.
  const n = await withDb(async (c) => (await c.query(`SELECT count FROM "RateLimit" WHERE key LIKE 'signinPair:a:teacher@example.com:%'`)).rows[0].count);
  expect(n).toBe(6);
});

test("the application form drops instant posts and refuses links", async ({ page }) => {
  const count = () => withDb(async (c) => Number((await c.query(`SELECT count(*) FROM "Application"`)).rows[0].count));
  const before = await count();
  await page.goto("/en/apply");
  await page.fill("#a-name", "Fast Bot");
  await page.fill("#a-phone", "+998 90 " + String(Date.now()).slice(-7));
  await page.click("main button[type=submit]");
  await expect(page.locator(".ref")).toBeVisible();
  expect(await count()).toBe(before);

  await page.goto("/en/apply");
  await page.fill("#a-name", "Link Sender");
  await page.fill("#a-phone", "+998 90 " + String(Date.now()).slice(-7));
  await page.fill("#a-note", "cheap offer at https://spam.example");
  await page.waitForTimeout(3_100);
  await page.click("main button[type=submit]");
  await expect(page.getByText("Links are not accepted")).toBeVisible();
  expect(await count()).toBe(before);
});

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

test("staff see their signed-in devices and can sign out the others", async ({ page, browser }) => {
  const other = await (await browser.newContext({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1" })).newPage();
  await loginStaff(other, DEMO_TEACHER.email, DEMO_TEACHER.password);
  await loginStaff(page, DEMO_TEACHER.email, DEMO_TEACHER.password);
  await page.goto("/en/admin/account");
  await expect(page.locator(".ses-list li")).toHaveCount(2);
  await expect(page.locator(".ses-list")).toContainText("Safari · iOS");
  await page.getByRole("button", { name: "Sign out all other devices" }).click();
  await page.locator(".modal").getByRole("button", { name: "Sign out all other devices" }).click();
  await expect(page.locator(".ses-list li")).toHaveCount(1);
  await other.goto("/en/admin/activity");
  await expect(other).toHaveURL(/admin\/login/);
  // The sign-in was written to the audit log with IP and device.
  const detail = await withDb(async (c) => (await c.query(`SELECT detail FROM "AuditLog" WHERE action = 'login' ORDER BY "createdAt" DESC LIMIT 1`)).rows[0].detail);
  expect(detail).toMatch(/·/);
});

test("the panel heartbeat extends a staff session; without one it is refused", async ({ page, request }) => {
  expect((await request.post("/api/admin/ping")).status()).toBe(401);
  await loginStaff(page, DEMO_TEACHER.email, DEMO_TEACHER.password);
  const exp = () => withDb(async (c) => new Date((await c.query(`SELECT "expiresAt" FROM "Session" s JOIN "Admin" a ON a.id = s."userId" WHERE a.email = $1 ORDER BY s."createdAt" DESC LIMIT 1`, [DEMO_TEACHER.email])).rows[0].expiresAt).getTime());
  await withDb((c) => c.query(`UPDATE "Session" SET "expiresAt" = now() + interval '1 hour' WHERE "userId" = (SELECT id FROM "Admin" WHERE email = $1)`, [DEMO_TEACHER.email]));
  const before = await exp();
  expect((await page.request.post("/api/admin/ping")).status()).toBe(204);
  expect(await exp()).toBeGreaterThan(before + 10 * 3600_000);
});

test("2FA: set up, sign in with a code, remember the device, and an email reset does not bypass it", async ({ page }) => {
  const M = { email: "manager@example.com", password: "demo-manager-1" };
  const { totpCode, stepAt } = await import("../src/lib/totp");
  try {
    await loginStaff(page, M.email, M.password);
    await page.goto("/en/admin/account");
    await page.getByRole("button", { name: "Turn on 2FA" }).click();
    const secret = (await page.locator(".tf-key").textContent())!.replace(/\s/g, "");
    expect(await withDb(async (c) => (await c.query(`SELECT "totpPending" FROM "Admin" WHERE email = $1`, [M.email])).rows[0].totpPending)).not.toContain(secret);
    await page.fill("#tf-code", "000000");
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText(/Wrong or old code/)).toBeVisible();
    await page.fill("#tf-code", totpCode(secret, stepAt()));
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText(/2FA is on/)).toBeVisible();

    // The password alone now opens nothing.
    await page.goto("about:blank"); // no open panel left to reload itself
    await page.context().clearCookies();
    await loginStaff(page, M.email, M.password);
    await expect(page.locator("#ad-code")).toBeVisible();
    expect((await page.context().cookies()).some((c) => c.name === "aplus_a")).toBe(false);
    // The code used for setup cannot be used again.
    await page.fill("#ad-code", totpCode(secret, stepAt()));
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText(/Wrong or old code/)).toBeVisible();
    await page.fill("#ad-code", totpCode(secret, stepAt() + 1));
    await page.check("input[name=remember]");
    await page.getByRole("button", { name: "Confirm" }).click();
    await page.waitForURL(/admin(?!\/login)/);

    // A remembered device skips the code next time.
    await page.goto("about:blank"); // no open panel left to reload itself
    await page.context().clearCookies({ name: "aplus_a" });
    await loginStaff(page, M.email, M.password);
    await expect(page).not.toHaveURL(/login/);

    // A password reset by email code changes the password but signs nobody in.
    await page.goto("about:blank"); // no open panel left to reload itself
    await page.context().clearCookies();
    await page.goto("/en/forgot?kind=staff");
    await page.fill("#fg-email", M.email);
    await page.getByRole("button", { name: "Send code" }).click();
    await expect(page.locator("#fg-code")).toBeVisible();
    await withDb((c) => c.query(`UPDATE "EmailCode" SET "codeHash" = $1 WHERE email = $2 AND "usedAt" IS NULL`, [codeHash(M.email, "111222"), M.email]));
    await page.fill("#fg-code", "111222");
    await page.fill("#fg-pw", M.password);
    await page.fill("#fg-pw2", M.password);
    await page.getByRole("button", { name: "Save the new password" }).click();
    await page.waitForURL(/admin\/login\?reset=1/);
    expect((await page.context().cookies()).some((c) => c.name === "aplus_a")).toBe(false);
  } finally {
    await withDb((c) => c.query(`UPDATE "Admin" SET "totpSecret" = NULL, "totpPending" = NULL, "totpEnabledAt" = NULL, "totpLastStep" = 0 WHERE email = $1`, [M.email]));
  }
});

test("a student deletes their own account: personal data goes, payments stay unlinked", async ({ page }) => {
  const { uniquePhone, loginStudent } = await import("./helpers");
  const phone = uniquePhone();
  await page.goto("/en/login");
  await page.fill("#r-name", "Leaving Student");
  await page.fill("#r-phone", phone);
  await page.fill("#r-pw", "leave-pass1");
  await page.fill("#r-pw2", "leave-pass1");
  await page.click("form:has(#r-name) button[type=submit]");
  await page.waitForURL(/cabinet/);
  const digits = phone.replace(/\D/g, "");
  const id = await withDb(async (c) => (await c.query(`SELECT id FROM "Student" WHERE phone = $1`, [digits])).rows[0].id);
  await withDb((c) => c.query(`INSERT INTO "Payment" (id, "studentId", amount, method, status, "updatedAt") VALUES ($1, $2, 500000, 'CASH', 'PAID', now())`, [`pay-del-${Date.now()}`, id]));

  await page.goto("/en/cabinet/password");
  await page.fill("#d-phone", phone);
  await page.fill("#d-pw", "wrong-pass");
  await page.check("input[name=sure]");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("Wrong phone or password")).toBeVisible();
  await page.fill("#d-pw", "leave-pass1");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.waitForURL(/login\?deleted=1/);
  await expect(page.getByText("Your account has been deleted.")).toBeVisible();

  const row = await withDb(async (c) => (await c.query(`SELECT name, phone, email, "deletedAt", (SELECT count(*) FROM "Payment" WHERE "studentId" = $1) AS pays FROM "Student" WHERE id = $1`, [id])).rows[0]);
  expect(row.name).toBe("Deleted account");
  expect(row.phone).not.toContain(digits);
  expect(row.email).toBeNull();
  expect(row.deletedAt).not.toBeNull();
  expect(Number(row.pays)).toBe(1);
  await loginStudent(page, phone, "leave-pass1");
  await expect(page).toHaveURL(/login/);
});

test("the privacy policy lists the services in three languages and is linked from the footer", async ({ page }) => {
  for (const [l, title] of [["uz", "Maxfiylik siyosati"], ["en", "Privacy policy"], ["ru", "Политика конфиденциальности"]]) {
    await page.goto(`/${l}/privacy`);
    await expect(page.locator(".page-head h2")).toHaveText(title);
    for (const svc of ["Telegram", "Click", "Payme", "Desmos", "Anthropic", "PostgreSQL", "SMTP"]) await expect(page.locator("article")).toContainText(svc);
  }
  await page.goto("/en");
  await page.locator("footer").getByRole("link", { name: "Privacy policy" }).click();
  await expect(page).toHaveURL(/\/en\/privacy/);
});

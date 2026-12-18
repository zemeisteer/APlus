import { test, expect } from "./fixtures";
import { createHash, createHmac } from "node:crypto";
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
  // This browser's own session (by its cookie), not just the newest one of the account.
  const token = (await page.context().cookies()).find((c) => c.name === "aplus_a")!.value;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const exp = () => withDb(async (c) => new Date((await c.query(`SELECT "expiresAt" FROM "Session" WHERE "tokenHash" = $1`, [tokenHash])).rows[0].expiresAt).getTime());
  // Leave the panel so its own heartbeat cannot run between the shortening below and the check.
  await page.goto("about:blank");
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
    const setupStep = stepAt();
    await page.fill("#tf-code", totpCode(secret, setupStep));
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText(/2FA is on/)).toBeVisible();

    // The password alone now opens nothing.
    await page.goto("about:blank"); // no open panel left to reload itself
    await page.context().clearCookies();
    await loginStaff(page, M.email, M.password);
    await expect(page.locator("#ad-code")).toBeVisible();
    expect((await page.context().cookies()).some((c) => c.name === "aplus_a")).toBe(false);
    // The code used for setup cannot be used again (the exact same code, even if a new 30-second step began).
    await page.fill("#ad-code", totpCode(secret, setupStep));
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText(/Wrong or old code/)).toBeVisible();
    await page.fill("#ad-code", totpCode(secret, Math.max(stepAt(), setupStep) + 1));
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
  await page.goto("/en/login?tab=register");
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
  await expect(page.getByText("Wrong phone number or password")).toBeVisible();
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

test("signed-out visitors get nothing from admin routes", async ({ request }) => {
  for (const url of ["/en/admin/students/export", "/en/admin/payments/export", "/en/admin/applications/export", "/api/admin/question-template"]) {
    const res = await request.get(url, { maxRedirects: 0 });
    expect([401, 403, 404, 307], url).toContain(res.status());
    expect(res.headers()["content-type"] ?? "", url).not.toMatch(/csv|spreadsheet/);
  }
  // Panel pages send a signed-out visitor to the sign-in page.
  const page = await request.get("/en/admin/students", { maxRedirects: 0 });
  expect([307, 308]).toContain(page.status());
  expect(page.headers().location).toMatch(/admin\/login/);
});

test("one student cannot open another student's receipt", async ({ browser }) => {
  const { DEMO_STUDENT, loginStudent, uniquePhone } = await import("./helpers");
  // A private receipt that belongs to the demo student.
  const owner = await withDb(async (c) => (await c.query(`SELECT id FROM "Student" WHERE phone = $1`, [DEMO_STUDENT.phone.replace(/\D/g, "")])).rows[0].id);
  const assetId = `asset-own-${Date.now()}`;
  await withDb((c) => c.query(`INSERT INTO "Asset" (id, mime, size, data, private, "ownerId") VALUES ($1, 'image/webp', 1, '\\x00', true, $2)`, [assetId, owner]));
  const mine = await browser.newContext();
  const p1 = await mine.newPage();
  await loginStudent(p1);
  await p1.waitForURL(/cabinet/);
  expect((await p1.request.get(`/api/assets/${assetId}`)).status()).toBe(200);
  const other = await browser.newContext();
  const p2 = await other.newPage();
  const phone = uniquePhone();
  await p2.goto("/en/login?tab=register");
  await p2.fill("#r-name", "Other Student");
  await p2.fill("#r-phone", phone);
  await p2.fill("#r-pw", "other-pass1");
  await p2.fill("#r-pw2", "other-pass1");
  await p2.click("form:has(#r-name) button[type=submit]");
  await p2.waitForURL(/cabinet/);
  expect((await p2.request.get(`/api/assets/${assetId}`)).status()).toBe(404);
  await mine.close();
  await other.close();
});

test("payment webhooks refuse a missing or wrong secret", async ({ request }) => {
  const rpc = (headers: Record<string, string>) => request.post("/api/pay/payme", { headers, data: { jsonrpc: "2.0", id: 1, method: "CheckPerformTransaction", params: { amount: 100, account: { order_id: "1" } } } });
  for (const h of [{} as Record<string, string>, { Authorization: "Basic " + Buffer.from("Paycom:").toString("base64") }, { Authorization: "Basic " + Buffer.from("Paycom:wrong").toString("base64") }]) {
    expect((await (await rpc(h)).json()).error.code).toBe(-32504);
  }
  const click = await request.post("/api/pay/click/prepare", { form: { click_trans_id: "1", service_id: "11111", merchant_trans_id: "1", amount: "1000", action: "0", sign_time: "2026-01-01 00:00:00", sign_string: "" } });
  expect((await click.json()).error).toBeLessThan(0);
});

test("a foreign site gets no cross-origin access", async ({ request }) => {
  const evil = { Origin: "https://evil.example" };
  const pre = await request.fetch("/api/admin/ping", { method: "OPTIONS", headers: { ...evil, "Access-Control-Request-Method": "POST" } });
  expect(pre.headers()["access-control-allow-origin"]).toBeUndefined();
  const get = await request.get("/en", { headers: evil });
  expect(get.headers()["access-control-allow-origin"]).toBeUndefined();
  expect(get.headers()["access-control-allow-credentials"]).toBeUndefined();
});

test("integration keys: teachers get a 404, an admin without 2FA cannot change them, and nothing is stored in plain text", async ({ page, browser }) => {
  await loginStaff(page, DEMO_TEACHER.email, DEMO_TEACHER.password);
  const r = await page.goto("/uz/admin/settings/keys");
  expect(r?.status()).toBe(404);

  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  await loginStaff(admin);
  await admin.goto("/uz/admin/settings/keys");
  await expect(admin.getByRole("heading", { name: "Integratsiya kalitlari" })).toBeVisible();
  // The e2e admin has no 2FA: the page says so and offers no way to change a key.
  await expect(admin.getByText("ikki bosqichli kirish (2FA) yoqilgan bo‘lishi kerak")).toBeVisible();
  await expect(admin.getByRole("button", { name: /Kiritish|Almashtirish/ })).toHaveCount(0);
  // No key is ever written unencrypted.
  const plain = await withDb(async (c) => (await c.query(`SELECT count(*)::int AS n FROM "IntegrationKey" WHERE value NOT LIKE '%.%.%'`)).rows[0].n);
  expect(plain).toBe(0);
  await ctx.close();
});

test("integration keys: with 2FA an admin saves a key; wrong or reused codes change nothing; only an encrypted value and the key name are kept", async ({ page }) => {
  const { totpCode, stepAt } = await import("../src/lib/totp");
  const value = "desmos-e2e-" + Date.now() + "-WXYZ";
  try {
    await loginStaff(page);
    await page.goto("/en/admin/account");
    await page.getByRole("button", { name: "Turn on 2FA" }).click();
    const secret = (await page.locator(".tf-key").textContent())!.replace(/\s/g, "");
    const setupStep = stepAt();
    await page.fill("#tf-code", totpCode(secret, setupStep));
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByText(/2FA is on/)).toBeVisible();

    await page.goto("/en/admin/settings/keys");
    const row = page.locator("li.keyrow", { hasText: "DESMOS_API_KEY" });
    await row.getByRole("button", { name: "Set" }).click();
    await row.locator("input[name=value]").fill(value);
    // A wrong code, then the code already used for the 2FA setup: both refused, nothing stored.
    await row.locator("input[name=code]").fill("000000");
    await row.getByRole("button", { name: "Save" }).click();
    await expect(row.locator(".err")).toContainText(/Wrong or used code/);
    await row.locator("input[name=code]").fill(totpCode(secret, setupStep));
    await row.getByRole("button", { name: "Save" }).click();
    await expect(row.locator(".err")).toContainText(/Wrong or used code/);
    expect(await withDb(async (c) => (await c.query(`SELECT count(*)::int AS n FROM "IntegrationKey"`)).rows[0].n)).toBe(0);

    await row.locator("input[name=code]").fill(totpCode(secret, Math.max(stepAt(), setupStep) + 1));
    await row.getByRole("button", { name: "Save" }).click();
    await expect(row).toContainText("••••WXYZ");
    await expect(row).toContainText("From panel");
    // The page never carries the value; the database keeps it encrypted; the audit log names the key only.
    expect(await page.content()).not.toContain(value);
    const stored = await withDb(async (c) => (await c.query(`SELECT value, last4 FROM "IntegrationKey" WHERE name = 'DESMOS_API_KEY'`)).rows[0]);
    expect(stored.value).not.toContain("desmos-e2e");
    expect(stored.value.split(".")).toHaveLength(3);
    expect(stored.last4).toBe("WXYZ");
    const audit = await withDb(async (c) => (await c.query(`SELECT target, detail FROM "AuditLog" WHERE action = 'integration_key.set' ORDER BY "createdAt" DESC LIMIT 1`)).rows[0]);
    expect(audit.target).toBe("DESMOS_API_KEY");
    expect(JSON.stringify(audit)).not.toContain("desmos-e2e");
  } finally {
    await withDb((c) => c.query(`DELETE FROM "IntegrationKey"`));
    await withDb((c) => c.query(`UPDATE "Admin" SET "totpSecret" = NULL, "totpPending" = NULL, "totpEnabledAt" = NULL, "totpLastStep" = 0 WHERE email = 'admin@example.com'`));
  }
});

test("a sign-in form sent before the page's scripts load never puts the password in the address", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  for (const [url, user, pw] of [["/en/login", "#l-phone", "#l-pw"], ["/en/admin/login", "input[name=email]", "input[name=password]"]]) {
    await page.goto(url);
    await page.fill(user, url.includes("admin") ? "nobody@example.com" : "901234567");
    await page.fill(pw, "never-in-a-url-123");
    expect(await page.locator(`form:has(${pw})`).getAttribute("method")).toBe("post");
    await page.locator(`form:has(${pw}) button[type=submit]`).first().click();
    await page.waitForLoadState();
    expect(page.url()).not.toContain("never-in-a-url");
  }
  await ctx.close();
});

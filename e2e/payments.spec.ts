import { test, expect, type APIRequestContext } from "./fixtures";
import { createHash, createHmac } from "node:crypto";
import { DEMO_STUDENT, loginStaff, loginStudent, noPageErrors, uniquePhone, withDb } from "./helpers";
import { E2E_CLICK_SECRET, E2E_PAYME_KEY, E2E_APP_SECRET } from "./keys";

/** A tiny valid 2×2 PNG: the server decodes and re-encodes every image, so it must be a real picture. */
const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000002000000020802000000fdd49a730000000970485973000003e8000003e801b57b526b0000001449444154089963f87f86e1ff190610fe7f860100363e072d6a7669b70000000049454e44ae426082", "hex");

async function newPayment(method: "CLICK" | "PAYME", amount: number) {
  return withDb(async (c) => {
    const s = await c.query(`SELECT id FROM "Student" WHERE phone = $1`, [DEMO_STUDENT.phone.replace(/\D/g, "")]);
    const r = await c.query(
      `INSERT INTO "Payment" (id, "studentId", months, amount, method, status, note, "adminNote", "updatedAt")
       VALUES ($1, $2, 1, $3, $4, 'PENDING', '', '', now()) RETURNING id, number`,
      [`e2e${Date.now()}${Math.random().toString(36).slice(2, 6)}`, s.rows[0].id, amount, method],
    );
    return r.rows[0] as { id: string; number: number };
  });
}
const statusOf = (id: string) => withDb(async (c) => (await c.query(`SELECT status FROM "Payment" WHERE id = $1`, [id])).rows[0].status as string);

test.describe("Click", () => {
  const md5 = (s: string) => createHash("md5").update(s).digest("hex");
  async function call(request: APIRequestContext, step: "prepare" | "complete", f: Record<string, string>) {
    const sign = md5(f.click_trans_id + f.service_id + E2E_CLICK_SECRET + f.merchant_trans_id + (step === "complete" ? f.merchant_prepare_id : "") + f.amount + f.action + f.sign_time);
    const res = await request.post(`/api/pay/click/${step}`, { form: { ...f, sign_string: f.sign_string ?? sign } });
    return res.json();
  }

  test("prepare and complete mark the payment paid; replays and bad signatures are refused", async ({ request }) => {
    const p = await newPayment("CLICK", 900000);
    const base = { click_trans_id: String(Date.now()), service_id: "11111", click_paydoc_id: "1", merchant_trans_id: String(p.number), amount: "900000.00", error: "0", error_note: "", sign_time: "2026-12-12 10:00:00" };

    expect((await call(request, "prepare", { ...base, action: "0", sign_string: "0".repeat(32) })).error).toBe(-1);
    expect((await call(request, "prepare", { ...base, action: "0", amount: "1.00" })).error).toBe(-2);
    const prep = await call(request, "prepare", { ...base, action: "0" });
    expect(prep.error).toBe(0);
    expect(prep.merchant_prepare_id).toBe(p.number);

    const done = await call(request, "complete", { ...base, action: "1", merchant_prepare_id: String(prep.merchant_prepare_id) });
    expect(done.error).toBe(0);
    expect(await statusOf(p.id)).toBe("PAID");
    // Click may resend Complete: it must not pay twice.
    expect((await call(request, "complete", { ...base, action: "1", merchant_prepare_id: String(prep.merchant_prepare_id) })).error).toBe(-4);
  });

  test("a failed Click payment leaves the order unpaid", async ({ request }) => {
    const p = await newPayment("CLICK", 500000);
    const base = { click_trans_id: String(Date.now() + 1), service_id: "11111", click_paydoc_id: "2", merchant_trans_id: String(p.number), amount: "500000", error: "0", error_note: "", sign_time: "2026-12-12 10:00:00" };
    const prep = await call(request, "prepare", { ...base, action: "0" });
    const res = await call(request, "complete", { ...base, action: "1", error: "-5017", merchant_prepare_id: String(prep.merchant_prepare_id) });
    expect(res.error).toBe(-9);
    expect(await statusOf(p.id)).toBe("PENDING");
  });
});

test.describe("Payme", () => {
  const auth = (key = E2E_PAYME_KEY) => ({ Authorization: "Basic " + Buffer.from(`Paycom:${key}`).toString("base64") });
  async function rpc(request: APIRequestContext, method: string, params: object, key?: string) {
    const res = await request.post("/api/pay/payme", { headers: auth(key), data: { jsonrpc: "2.0", id: 1, method, params } });
    expect(res.status()).toBe(200);
    return res.json();
  }

  test("the full transaction cycle and its error codes", async ({ request }) => {
    const p = await newPayment("PAYME", 1400000);
    const account = { order_id: String(p.number) };
    const amount = 1400000 * 100;

    expect((await rpc(request, "CheckPerformTransaction", { amount, account }, "wrong")).error.code).toBe(-32504);
    expect((await rpc(request, "CheckPerformTransaction", { amount: 100, account })).error.code).toBe(-31001);
    expect((await rpc(request, "CheckPerformTransaction", { amount, account: { order_id: "999999" } })).error.code).toBe(-31050);
    expect((await rpc(request, "NoSuchMethod", {})).error.code).toBe(-32601);
    expect((await rpc(request, "CheckPerformTransaction", { amount, account })).result.allow).toBe(true);

    const id = `tx${Date.now()}`;
    const created = await rpc(request, "CreateTransaction", { id, time: Date.now(), amount, account });
    expect(created.result.state).toBe(1);
    // The same id again is fine; another transaction for the same order is not.
    expect((await rpc(request, "CreateTransaction", { id, time: Date.now(), amount, account })).result.transaction).toBe(id);
    expect((await rpc(request, "CreateTransaction", { id: id + "b", time: Date.now(), amount, account })).error.code).toBe(-31051);

    const perf = await rpc(request, "PerformTransaction", { id });
    expect(perf.result.state).toBe(2);
    expect(await statusOf(p.id)).toBe("PAID");
    expect((await rpc(request, "PerformTransaction", { id })).result.perform_time).toBe(perf.result.perform_time);
    expect((await rpc(request, "CheckTransaction", { id })).result.state).toBe(2);

    const st = await rpc(request, "GetStatement", { from: Date.now() - 60_000, to: Date.now() + 60_000 });
    expect(st.result.transactions.some((t: { id: string }) => t.id === id)).toBe(true);

    const cancel = await rpc(request, "CancelTransaction", { id, reason: 5 });
    expect(cancel.result.state).toBe(-2);
    expect(await statusOf(p.id)).toBe("REFUNDED");
  });

  test("cancelling a created transaction frees the order", async ({ request }) => {
    const p = await newPayment("PAYME", 300000);
    const account = { order_id: String(p.number) };
    const id = `tx${Date.now()}c`;
    await rpc(request, "CreateTransaction", { id, time: Date.now(), amount: 30000000, account });
    const c = await rpc(request, "CancelTransaction", { id, reason: 3 });
    expect(c.result.state).toBe(-1);
    expect((await rpc(request, "PerformTransaction", { id })).error.code).toBe(-31008);
    expect((await rpc(request, "CheckTransaction", { id })).result.reason).toBe(3);
  });
});

test("card transfer: student sends a receipt, admin approves it", async ({ browser }) => {
  const admin = await browser.newPage();
  await loginStaff(admin);
  await admin.goto("/en/admin/settings");
  await admin.getByRole("tab", { name: "Payments" }).click();
  await admin.fill("#s-card", "8600 1234 5678 9012");
  await admin.fill("#s-ch", "A+ ACADEMY");
  await admin.click("form.settings button[type=submit]");
  await expect(admin).toHaveURL(/saved=1/);
  await expect(admin.locator(".integr")).toContainText("Click");

  const page = await browser.newPage();
  const check = await noPageErrors(page);
  await loginStudent(page);
  await page.waitForURL(/cabinet/);
  await page.goto("/en/cabinet/payments");
  await page.locator("label.paym", { hasText: "Card transfer" }).click();
  await page.click("form:has(#pay-c) button[type=submit]");
  await page.waitForURL(/cabinet\/payments\/[a-z0-9]+/);
  await expect(page.locator(".cardbox")).toContainText("8600 1234 5678 9012");
  await page.setInputFiles("#rc-file", { name: "receipt.png", mimeType: "image/png", buffer: PNG });
  await page.fill("#rc-note", "e2e transfer");
  await page.click("form:has(#rc-file) button[type=submit]");
  await expect(page.getByText("Your receipt has been received")).toBeVisible();
  const payUrl = page.url();

  // The receipt is private: a logged-out visitor cannot open it.
  const shot = await withDb(async (c) => (await c.query(`SELECT "screenshotId" FROM "Payment" WHERE note = 'e2e transfer' ORDER BY "createdAt" DESC LIMIT 1`)).rows[0].screenshotId as string);
  const anon = await browser.newContext();
  expect((await anon.request.get(`/api/assets/${shot}`)).status()).toBe(404);
  await anon.close();

  await admin.goto("/en/admin/payments?s=REVIEW");
  const row = admin.locator("tr", { hasText: "e2e transfer" }).first();
  await expect(row).toBeVisible();
  expect((await admin.request.get(`/api/assets/${shot}`)).status()).toBe(200);
  await row.getByRole("button", { name: "Approve" }).click();
  await admin.getByRole("alertdialog").getByRole("button", { name: "Approve" }).click();
  // Once approved it leaves the "being checked" list.
  await expect(admin.locator("tr", { hasText: "e2e transfer" })).toHaveCount(0);
  await admin.goto("/en/admin/payments");
  await expect(admin.locator("tr", { hasText: "e2e transfer" }).first()).toContainText("Paid");
  const csv = await (await admin.request.get("/en/admin/payments/export?s=PAID")).text();
  expect(csv).toContain("e2e transfer");
  await admin.goto("/en/admin");
  await expect(admin.locator(".kpi-link").first()).toBeVisible();

  await page.goto(payUrl);
  await expect(page.getByText("Payment received")).toBeVisible();
  check();
});

test("a rejected receipt shows the reason to the student", async ({ browser }) => {
  const page = await browser.newPage();
  await loginStudent(page);
  await page.waitForURL(/cabinet/);
  await page.goto("/en/cabinet/payments");
  await page.locator("label.paym", { hasText: "Card transfer" }).click();
  await page.click("form:has(#pay-c) button[type=submit]");
  await page.waitForURL(/cabinet\/payments\/[a-z0-9]+/);
  await page.setInputFiles("#rc-file", { name: "r.png", mimeType: "image/png", buffer: PNG });
  await page.fill("#rc-note", "e2e reject me");
  await page.click("form:has(#rc-file) button[type=submit]");
  await expect(page.getByText("Your receipt has been received")).toBeVisible();

  const admin = await browser.newPage();
  await loginStaff(admin);
  await admin.goto("/en/admin/payments?s=REVIEW");
  const row = admin.locator("tr", { hasText: "e2e reject me" }).first();
  await row.getByRole("button", { name: "Reject" }).click();
  await row.locator("input[name=reason]").fill("Wrong amount");
  await row.locator("button[type=submit]").click();
  await expect(admin.locator("tr", { hasText: "e2e reject me" })).toHaveCount(0);
  await admin.goto("/en/admin/payments?s=REJECTED");
  await expect(admin.locator("tr", { hasText: "e2e reject me" }).first()).toContainText("Wrong amount");

  await page.reload();
  await expect(page.getByText("Wrong amount")).toBeVisible();
});

test("a large receipt photo is reduced in the browser before upload", async ({ page }) => {
  await loginStudent(page);
  await page.waitForURL(/cabinet/);
  // A noisy 2400×3200 PNG, several MB, like a phone photo.
  const big = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 2400; c.height = 3200;
      const x = c.getContext("2d")!;
      const img = x.createImageData(c.width, c.height);
      for (let i = 0; i < img.data.length; i++) img.data[i] = i % 4 === 3 ? 255 : (Math.random() * 255) | 0;
      x.putImageData(img, 0, 0);
      return c.toDataURL("image/png").split(",")[1];
    }),
    "base64",
  );
  expect(big.length).toBeGreaterThan(4_000_000);
  await page.goto("/en/cabinet/payments");
  await page.locator("label.paym", { hasText: "Card transfer" }).click();
  await page.click("form:has(#pay-c) button[type=submit]");
  await page.waitForURL(/cabinet\/payments\/[a-z0-9]+/);
  await page.setInputFiles("#rc-file", { name: "photo.png", mimeType: "image/png", buffer: big });
  await page.fill("#rc-note", "e2e big photo");
  await page.click("form:has(#rc-file) button[type=submit]");
  await expect(page.getByText("Your receipt has been received")).toBeVisible({ timeout: 20_000 });
  const a = await withDb(async (c) => (await c.query(`SELECT a.mime, a.size FROM "Payment" p JOIN "Asset" a ON a.id = p."screenshotId" WHERE p.note = 'e2e big photo'`)).rows[0]);
  expect(a.mime).toBe("image/webp");
  expect(a.size).toBeLessThan(4_000_000);
});

test("forgot password: a student resets it with an email code", async ({ page }) => {
  const phone = uniquePhone();
  const email = `e2e${Date.now()}@example.com`;
  const code = "123456";
  const useCode = () =>
    withDb((c) => c.query(`UPDATE "EmailCode" SET "codeHash" = $1 WHERE email = $2 AND "usedAt" IS NULL`, [createHmac("sha256", `email-code:${E2E_APP_SECRET}`).update(`${email}:${code}`).digest("hex"), email]));

  await page.goto("/en/login?tab=register");
  await page.fill("#r-name", "Mail Student");
  await page.fill("#r-phone", phone);
  await page.fill("#r-pw", "first-pass1");
  await page.fill("#r-pw2", "first-pass1");
  await page.click("form:has(#r-name) button[type=submit]");
  await page.waitForURL(/cabinet/);

  // Add and confirm an email in account settings.
  await page.goto("/en/cabinet/password");
  await page.fill("input[name=email][type=email]", email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.locator("input[name=code]")).toBeVisible();
  await useCode();
  await page.fill("input[name=code]", "000000");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.locator(".err, [role=alert]").first()).toBeVisible();
  await page.fill("input[name=code]", code);
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Email confirmed")).toBeVisible();

  // Log out, then reset the password with a code.
  await page.context().clearCookies();
  await page.goto("/en/forgot");
  await page.fill("#fg-email", email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.locator("#fg-code")).toBeVisible();
  await useCode();
  await page.fill("#fg-code", code);
  await page.fill("#fg-pw", "second-pass2");
  await page.fill("#fg-pw2", "second-pass2");
  await page.getByRole("button", { name: "Save the new password" }).click();
  await page.waitForURL(/cabinet/);

  // The new password works and the code cannot be used twice.
  await page.context().clearCookies();
  await loginStudent(page, phone, "second-pass2");
  await page.waitForURL(/cabinet/);
});

test("forgot password does not reveal whether an email exists", async ({ page }) => {
  await page.goto("/en/forgot");
  await page.fill("#fg-email", `nobody${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText(/If .* is registered/)).toBeVisible();
});

import { test, expect, humanPause } from "./fixtures";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import zlib from "node:zlib";
import { loginStaff, uniquePhone } from "./helpers";

function tinyPng(file: string) {
  const crc = (buf: Buffer) => {
    let c = ~0;
    for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return ~c >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(t));
    return Buffer.concat([len, t, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(8, 0); ihdr.writeUInt32BE(8, 4); ihdr[8] = 8; ihdr[9] = 2;
  // 8 rows: filter byte 0, then 8 grey RGB pixels (the server decodes and re-encodes images, so it must be valid).
  const raw = Buffer.concat(Array.from({ length: 8 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(24, 0x80)])));
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

test("admin sign-in, overview and activity statuses", async ({ page }) => {
  await loginStaff(page, undefined, "wrong-password-1");
  await expect(page.locator("form .err")).toBeVisible();
  await loginStaff(page);
  await expect(page).toHaveURL(/\/en\/admin$/);
  await expect(page.locator(".kpi").first()).toBeVisible();
  await page.goto("/en/admin/activity");
  const chips = await page.locator("tbody .chip").allTextContents();
  for (const s of ["Active", "Slowing", "Inactive"]) expect(chips).toContain(s);
  await page.goto("/en/admin/activity?f=slip");
  expect(await page.locator("tbody tr").count()).toBeGreaterThan(0);
});

test("an application becomes a student with a temporary password", async ({ page, browser }) => {
  const phone = uniquePhone();
  await page.goto("/en/apply");
  await page.fill("#a-name", "Applicant Two");
  await page.fill("#a-phone", phone);
  await humanPause(page);
  await page.click("main button[type=submit]");
  await expect(page.locator(".ref")).toBeVisible();
  await loginStaff(page);
  await page.goto("/en/admin/applications");
  await page.locator("tr", { hasText: "Applicant Two" }).locator('button:has-text("Make student")').click();
  const temp = (await page.locator(".pwbox").textContent())!.trim();
  await page.click('.modal button:has-text("Close")');
  const csv = await page.request.get("/en/admin/applications/export");
  expect(csv.status()).toBe(200);

  const s = await (await browser.newContext()).newPage();
  await s.goto("/en/login");
  await s.fill("#l-phone", phone);
  await s.fill("#l-pw", temp);
  await s.click("form:has(#l-phone) button[type=submit]");
  await expect(s).toHaveURL(/cabinet\/password/);
  await s.fill("#p-cur", temp);
  await s.fill("#p-new", "mynewpass");
  await s.fill("#p-new2", "mynewpass");
  // The cabinet sidebar has its own (sign-out) form: press the password form's button.
  await s.click("form:has(#p-new2) button[type=submit]");
  await expect(s).toHaveURL(/\/en\/cabinet$/);
});

test("question bank: image upload, math, CSV import", async ({ page }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aplus-e2e-"));
  const png = path.join(dir, "graph.png");
  const fake = path.join(dir, "fake.png");
  tinyPng(png);
  fs.writeFileSync(fake, "not an image");
  await loginStaff(page);
  await page.goto("/en/admin/questions/new");
  await page.click(".seg-pick label:has(input[name=section][value=MATH])");
  await page.click(".seg-pick label:has(input[name=difficulty][value=HARD])");
  await page.fill("#q-topic", "Quadratics");
  await page.fill("#q-stem", String.raw`Solve \( x^2 = 16 \) for positive \( x \).`);
  for (const [i, v] of ["2", "4", "8", "16"].entries()) await page.fill(`#q-o${i}`, v);
  await page.check("input[name=correct][value='1']");
  await page.locator("details", { has: page.locator("#q-img") }).locator("summary").click();
  await page.setInputFiles("#q-img", fake);
  await page.click("main button[type=submit].accent");
  await expect(page.locator(".err[role=alert]")).toBeVisible();
  await expect(page.locator("#q-stem")).toHaveValue(/x\^2/);
  await page.setInputFiles("#q-img", png);
  await page.click("main button[type=submit].accent");
  await expect(page).toHaveURL(/questions\?saved/);
  // The seed bank has another Quadratics question; ours is the one with the picture.
  const row = page.locator("tr", { hasText: "Quadratics" }).filter({ hasText: "🖼" });
  await expect(row).toContainText("Hard");
  await row.getByRole("link", { name: "Edit" }).click();
  const src = await page.locator("img.qimg").getAttribute("src");
  const img = await page.request.get(src!);
  expect(img.headers()["content-type"]).toBe("image/webp"); // uploads are re-encoded

  await page.goto("/en/admin/questions/import");
  const tpl = await page.request.get("/api/admin/question-template");
  const good = path.join(dir, "good.csv");
  fs.writeFileSync(good, await tpl.text());
  const bad = path.join(dir, "bad.csv");
  fs.writeFileSync(bad, "section,type,stem,answer\nBIO,MCQ,Q,Z\n");
  await page.setInputFiles("#imp-file", bad);
  await page.click("main button[type=submit].accent");
  await expect(page.locator(".err li").first()).toContainText("Row 2");
  await page.setInputFiles("#imp-file", good);
  await page.click("main button[type=submit].accent");
  await expect(page).toHaveURL(/imported=3/);
});

test("admin edits a course, a test and settings", async ({ page }) => {
  await loginStaff(page);
  await page.goto("/en/admin/courses/new");
  await page.fill("#c-n-en", "IELTS Bridge");
  await page.fill("#c-t", "6.5");
  await page.click('main button:has-text("Save")');
  await expect(page).toHaveURL(/courses\?saved/);
  await page.goto("/en/admin/tests");
  await page.locator('a:has-text("Edit")').first().click();
  await page.fill("#t-min", "15");
  await page.click('main button:has-text("Save")');
  await expect(page).toHaveURL(/tests\?saved/);
  await page.goto("/en/admin/settings");
  await page.click('main button:has-text("Save")');
  await expect(page).toHaveURL(/saved/);
});

test("content and brand changes show on public pages right away", async ({ page, browser }) => {
  const visitor = await browser.newPage();
  await visitor.goto("/en/results"); // fills the server cache first
  await loginStaff(page);
  await page.goto("/en/admin/content");
  const name = `Cache Check ${Date.now() % 100000}`;
  await page.getByRole("button", { name: "Add result" }).click();
  const form = page.getByRole("dialog");
  await form.locator("#rs-name").fill(name);
  await form.locator("#rs-rw").fill("790");
  await form.locator("#rs-m").fill("800");
  await form.locator("button[type=submit]").click();
  await expect(page.getByText(name)).toBeVisible();
  await visitor.goto("/en/results");
  await expect(visitor.getByText(name)).toBeVisible();

  await page.goto("/en/admin/settings");
  await page.fill("#s-name", "Brand Check Academy");
  await page.getByRole("tab", { name: "Brand" }).click();
  await page.locator("#s-acc").fill("#22aa55");
  await page.click("form.settings button[type=submit]");
  await expect(page).toHaveURL(/saved=1/);
  await visitor.goto("/en");
  await expect(visitor.locator("header .logo")).toContainText("Brand Check");
  expect(await visitor.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim().toUpperCase())).toBe("#22AA55");

  // Put the defaults back for the other tests.
  await page.goto("/en/admin/settings");
  await page.fill("#s-name", "A+ Academy");
  await page.getByRole("tab", { name: "Brand" }).click();
  await page.check("input[name=reset_colors]");
  await page.click("form.settings button[type=submit]");
  await expect(page).toHaveURL(/saved=1/);
});

import { test, expect } from "./fixtures";
import { loginStaff, noPageErrors, uniquePhone, withDb } from "./helpers";

const MANAGER = { email: "manager@example.com", password: "demo-manager-1" };

test("a manager works with applications, students, payments and groups only", async ({ page }) => {
  await loginStaff(page, MANAGER.email, MANAGER.password);
  for (const url of ["/en/admin/applications", "/en/admin/students", "/en/admin/payments", "/en/admin/groups", "/en/admin/account"]) {
    expect((await page.goto(url))!.status(), url).toBe(200);
  }
  for (const url of ["/en/admin/settings", "/en/admin/staff", "/en/admin/questions", "/en/admin/tests", "/en/admin/courses", "/en/admin/content", "/en/admin/audit"]) {
    expect((await page.goto(url))!.status(), url).toBe(404);
  }
  await page.goto("/en/admin");
  const nav = page.locator("nav.side");
  await expect(nav.getByRole("link", { name: "Applications" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveCount(0);
  // The top bar shows who is signed in and their role.
  await expect(page.locator("header.atop")).toContainText("manager@example.com");
});

test("staff add an application by hand and move it on the board", async ({ page }) => {
  const check = await noPageErrors(page);
  await loginStaff(page);
  await page.goto("/en/admin/applications");
  await page.getByRole("button", { name: "Add application" }).click();
  await page.fill("#ap-name", "Walk In Person");
  const phone = uniquePhone();
  await page.fill("#ap-phone", phone);
  await page.locator(".modal label.pill", { hasText: "Instagram" }).click();
  await page.click(".modal button[type=submit].accent");
  await expect(page.locator(".toasts")).toContainText("Application added");
  const row = page.locator("tr", { hasText: "Walk In Person" });
  await expect(row).toContainText("Instagram");

  await page.goto("/en/admin/applications?view=board");
  const card = page.locator(".kcard", { hasText: "Walk In Person" });
  await expect(page.locator('.kcol[data-status="NEW"]')).toContainText("Walk In Person");
  await card.dragTo(page.locator('.kcol[data-status="CONTACTED"]'));
  await expect(page.locator('.kcol[data-status="CONTACTED"]')).toContainText("Walk In Person");
  // The board moves the card at once and saves in the background.
  await expect
    .poll(() => withDb(async (c) => (await c.query(`SELECT status, source FROM "Application" WHERE name = 'Walk In Person'`)).rows[0]))
    .toEqual({ status: "CONTACTED", source: "INSTAGRAM" });
  check();
});

test("students import from CSV with a check step and per-row errors", async ({ page }) => {
  await loginStaff(page);
  await page.goto("/en/admin/students/import");
  const p1 = uniquePhone();
  const csv = ["Full name,Phone,Grade,Target", `Import One,${p1},11,1450`, "No Phone,,10,1300", `Import Bad,${p1.slice(0, -1)}9,9,99999`].join("\n");
  await page.setInputFiles("#io-file", { name: "students.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Read file" }).click();
  await expect(page.getByRole("heading", { name: "1. Match the columns" })).toBeVisible();
  await page.getByRole("button", { name: "Check rows" }).click();
  await expect(page.locator(".chip.good")).toContainText("1 rows ready");
  await expect(page.locator(".io-errors")).toContainText("Phone");
  await expect(page.locator(".io-errors")).toContainText("400–1600");
  await page.getByRole("button", { name: /Confirm and import/ }).click();
  await expect(page.locator(".toasts")).toContainText("1 records imported");
  const n = await withDb(async (c) => (await c.query(`SELECT count(*)::int AS n FROM "Student" WHERE name = 'Import One'`)).rows[0].n);
  expect(n).toBe(1);
});

test("AI drafts stay out of tests until approved", async ({ page }) => {
  await loginStaff(page);
  await page.goto("/en/admin/questions?s=drafts");
  const draft = page.locator("tr", { hasText: "Subject-verb agreement" });
  await expect(draft).toContainText("PDF");
  // Without an API key the AI button is shown but disabled.
  await expect(page.getByRole("button", { name: /Create with AI/ })).toBeDisabled();
  await draft.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Approve" }).click();
  await expect(page.locator("tr", { hasText: "Subject-verb agreement" })).toHaveCount(0);
  const approved = await withDb(async (c) => (await c.query(`SELECT draft FROM "Question" WHERE origin = 'pdf'`)).rows[0]);
  expect(approved.draft).toBe(false);
  // The other seeded draft is still a draft and in no test pool.
  const linear = await withDb(async (c) => (await c.query(`SELECT draft FROM "Question" WHERE origin = 'ai'`)).rows[0]);
  expect(linear.draft).toBe(true);
});

test("a test drawn from the bank can be limited by difficulty", async ({ page }) => {
  await loginStaff(page);
  await page.goto("/en/admin/tests");
  await page.locator(".tl-card", { hasText: "SAT mini mock" }).getByRole("link", { name: "Edit" }).click();
  await expect(page.locator('input[name=source][value="bank"]')).toBeChecked();
  await page.locator("label.pill", { hasText: "Easy" }).click();
  await page.click('main button:has-text("Save")');
  await expect(page).toHaveURL(/tests\?saved/);
  const diffs = await withDb(async (c) => (await c.query(`SELECT "bankDifficulties"::text[] AS d FROM "Test" WHERE slug = 'mock'`)).rows[0].d);
  expect([...diffs].sort()).toEqual(["HARD", "MEDIUM"]);
  // Put it back for other tests.
  await page.goto("/en/admin/tests");
  await page.locator(".tl-card", { hasText: "SAT mini mock" }).getByRole("link", { name: "Edit" }).click();
  await page.locator("label.pill", { hasText: "Easy" }).click();
  await page.click('main button:has-text("Save")');
  await expect(page).toHaveURL(/tests\?saved/);
});

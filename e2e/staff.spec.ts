import { test, expect } from "@playwright/test";
import { DEMO_TEACHER, loginStaff } from "./helpers";

test("a teacher sees only their own groups and no admin pages", async ({ page }) => {
  await loginStaff(page, DEMO_TEACHER.email, DEMO_TEACHER.password);
  await expect(page).toHaveURL(/\/en\/admin\/activity$/);
  const nav = await page.locator("nav.side a").allInnerTexts();
  for (const hidden of ["Applications", "Courses", "Staff", "Site settings"]) expect(nav.join("|")).not.toContain(hidden);
  await expect(page.locator("tbody tr")).toHaveCount(4);
  for (const url of ["/en/admin/applications", "/en/admin/settings", "/en/admin/staff", "/en/admin/audit", "/en/admin/courses", "/en/admin/tests"]) {
    expect((await page.goto(url))!.status(), url).toBe(404);
  }
  expect((await page.request.get("/en/admin/applications/export")).status()).toBe(403);
  await page.goto("/en/admin/groups");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody tr")).toContainText("SAT-A1");
});

test("admin creates a teacher, a group, and the audit log records it", async ({ page, browser }) => {
  await loginStaff(page);
  await page.goto("/en/admin/staff");
  await page.fill("form.toolbar input[name=name]", "Kamola T.");
  await page.fill("form.toolbar input[name=email]", "kamola@example.com");
  await page.click("form.toolbar button[type=submit]");
  const temp = (await page.locator(".pwbox").textContent())!.trim();
  expect(temp).toMatch(/^\w{3}-\w{3}-\w{3}$/);
  await page.click(".modal button");

  await page.goto("/en/admin/groups");
  await page.fill("#g-name", "SAT-C3");
  await page.selectOption("#g-teach", { label: "Kamola T." });
  await page.click("main button[type=submit].accent");
  await expect(page).toHaveURL(/groups\/\w+\?saved/);
  await page.selectOption("select[name=studentId]", { index: 1 });
  await page.click('form.row button:has-text("+")');
  await expect(page.locator("tbody tr")).toHaveCount(1);

  // The new teacher must replace the temporary password first.
  const k = await (await browser.newContext()).newPage();
  await loginStaff(k, "kamola@example.com", temp);
  await expect(k).toHaveURL(/\/admin\/account$/);
  await expect(k.locator("nav.side")).toHaveCount(0);
  await k.goto("/en/admin/activity");
  await expect(k).toHaveURL(/\/admin\/account$/);
  await k.fill("#sp-cur", temp);
  await k.fill("#sp-new", "kamola-strong-1");
  await k.fill("#sp-new2", "kamola-strong-1");
  await k.click("main button[type=submit]");
  await k.waitForURL(/admin(\/activity|\?pw)/);
  await k.goto("/en/admin/activity");
  await expect(k.locator("tbody tr td:first-child b")).toHaveCount(1);

  // Disabling the account signs them out.
  await page.goto("/en/admin/staff");
  const row = page.locator("tr", { hasText: "kamola@example.com" });
  await row.getByRole("button", { name: "Disable" }).click();
  await row.getByRole("button").last().click();
  await expect(row.locator(".chip.bad")).toBeVisible();
  await k.goto("/en/admin/activity");
  await expect(k).toHaveURL(/\/admin\/login$/);

  await page.goto("/en/admin/audit");
  const actions = await page.locator("tbody td.mono:nth-child(3)").allInnerTexts();
  for (const a of ["staff.create", "group.create", "student.group", "staff.disable", "staff.password_change", "login"]) expect(actions).toContain(a);
});

import { test, expect, type Page } from "./fixtures";
import { loginStaff, loginStudent } from "./helpers";

/** The page must not scroll sideways on a 390px-wide phone (wide tables scroll inside their own box). */
async function noSideScroll(page: Page) {
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sw, `page is ${sw}px wide on a ${cw}px screen`).toBeLessThanOrEqual(cw + 1);
}

test("public pages fit a phone screen", async ({ page }) => {
  for (const url of ["/uz", "/en/courses", "/en/teachers", "/en/results", "/en/apply", "/en/login", "/ru/privacy"]) {
    await page.goto(url);
    await noSideScroll(page);
  }
  await page.goto("/en");
  await page.click("button.menu-btn");
  await expect(page.locator("nav.main.open")).toBeVisible();
  await page.click('nav.main.open a:has-text("Courses")');
  await expect(page).toHaveURL(/\/en\/courses$/);
});

test("cabinet, practice and the test runner fit a phone screen", async ({ page }) => {
  await loginStudent(page);
  await expect(page).toHaveURL(/cabinet$/);
  await noSideScroll(page);
  await page.goto("/en/cabinet/practice");
  await noSideScroll(page);
  await page.goto("/en/cabinet");
  await page.locator(".testrow form button").first().click();
  await expect(page).toHaveURL(/cabinet\/test\//);
  await noSideScroll(page);
  await expect(page.locator(".timer")).toBeVisible();
  await page.locator(".opt").first().click();
  await expect(page.locator(".opt").first()).toHaveAttribute("aria-checked", "true");
});

test("admin pages fit a phone screen", async ({ page }) => {
  await loginStaff(page);
  for (const url of [
    "/en/admin", "/en/admin/activity", "/en/admin/students", "/en/admin/groups", "/en/admin/questions",
    "/en/admin/applications", "/en/admin/applications?view=board", "/en/admin/payments", "/en/admin/courses",
    "/en/admin/settings", "/en/admin/staff", "/en/admin/content", "/en/admin/account", "/en/admin/students/import",
  ]) {
    await page.goto(url);
    await noSideScroll(page);
  }
});

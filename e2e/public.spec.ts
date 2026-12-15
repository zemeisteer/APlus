import { test, expect, humanPause } from "./fixtures";
import { noPageErrors } from "./helpers";

test("home page in three languages with a working warm-up question", async ({ page }) => {
  const check = await noPageErrors(page);
  await page.goto("/uz");
  await page.locator(".sheet .opt").first().click();
  await expect(page.locator(".hq-foot .ex")).toBeVisible();
  for (const l of ["en", "ru"]) {
    await page.goto(`/${l}`);
    await expect(page.locator("h1")).not.toBeEmpty();
    await expect(page.locator("html")).toHaveAttribute("lang", l);
  }
  check();
});

test("root redirects to a language and switching language keeps the page and filter", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/(uz|en|ru)$/);
  await page.goto("/en/results?min=1500");
  const rows = await page.locator(".rrow").count();
  await page.click('.langs a:has-text("RU")');
  await expect(page).toHaveURL(/\/ru\/results\?min=1500$/);
  await expect(page.locator(".rrow")).toHaveCount(rows);
});

test("course and teacher pages list seeded content", async ({ page }) => {
  await page.goto("/en/courses");
  expect(await page.locator(".card").count()).toBeGreaterThanOrEqual(3);
  await expect(page.locator("body")).toContainText("SAT Advanced");
  await page.goto("/en/teachers");
  await expect(page.locator("body")).toContainText("Dilnoza Karimova");
});

test("application form validates and returns a reference", async ({ page }) => {
  await page.goto("/en/apply");
  await page.click("main button[type=submit]");
  await expect(page.locator(".err").first()).toBeVisible();
  await page.fill("#a-name", "Test Applicant");
  await page.fill("#a-phone", "+998 90 " + String(Date.now()).slice(-7));
  await page.selectOption("#a-course", { index: 1 });
  await humanPause(page);
  await page.click("main button[type=submit]");
  await expect(page.locator(".ref")).toHaveText(/^A\+-\d+|\S+/);
});

import { test, expect } from "./fixtures";
import { loginStudent, noPageErrors, uniquePhone } from "./helpers";

test("wrong password is refused, right one opens the cabinet with activity", async ({ page }) => {
  await loginStudent(page, undefined, "wrong-password");
  await expect(page.locator("form .err")).toBeVisible();
  await page.fill("#l-pw", "demo1234");
  await page.click("form:has(#l-phone) button[type=submit]");
  await expect(page).toHaveURL(/\/en\/cabinet$/);
  await expect(page.locator(".heat")).toBeVisible();
  expect(await page.locator(".heat .hc.l4").count()).toBeGreaterThan(0);
});

test("a new student registers, practises and takes a timed test", async ({ page }) => {
  const check = await noPageErrors(page);
  const phone = uniquePhone();
  await page.goto("/en/login?tab=register");
  await page.fill("#r-name", "New Student");
  await page.fill("#r-phone", phone);
  await page.fill("#r-pw", "secret12");
  await page.fill("#r-pw2", "secret12");
  await page.click("form:has(#r-name) button[type=submit]");
  await expect(page).toHaveURL(/\/en\/cabinet$/);

  // Practice: three questions
  await page.goto("/en/cabinet/practice");
  for (let i = 0; i < 3; i++) {
    await expect(page.locator(".sheet .stem")).toBeVisible();
    if (await page.locator(".sheet .opt").count()) await page.locator(".sheet .opt").first().click();
    else {
      await page.fill("#pr-num", "60");
      await page.click('button:has-text("Check")');
    }
    await expect(page.locator(".hq-foot .ex")).toBeVisible();
    await page.click('.hq-foot button:has-text("Next question")');
    await expect(page.locator(".hq-foot")).toHaveCount(0);
  }

  // Placement test (classic format)
  await page.goto("/en/cabinet");
  await page.locator(".testrow form button").first().click();
  await expect(page).toHaveURL(/cabinet\/test\//);
  const html = await page.content();
  expect(/"answer"\s*:/.test(html) || html.includes("explanation"), "correct answers must not reach the browser").toBe(false);
  await page.keyboard.press("b");
  await page.keyboard.press("ArrowRight");
  await page.locator(".opt").nth(2).click();
  await page.click(".flag");
  await expect(page.locator(".savestate")).toHaveText(/Saved/);
  await page.reload();
  await expect(page.locator(".nav-grid button.a")).toHaveCount(2);
  await expect(page.locator(".nav-grid button.f")).toHaveCount(1);
  await page.click('.runbar button:has-text("Finish")');
  await page.click(".modal button.accent");
  await expect(page.locator(".score-big")).toBeVisible();
  expect(await page.locator(".rv").count()).toBeGreaterThan(0);
  check();
});

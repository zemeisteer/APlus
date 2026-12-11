import { test, expect, type Page } from "@playwright/test";
import { loginStudent, noPageErrors, withDb } from "./helpers";

type Row = { id: string; stage: number; status: string; questionIds: string[]; modules: { section: string; n: number; route: string | null; from: number; to: number; start: number; end: number }[]; answers: Record<string, string>; total: number; rwScore: number; mathScore: number };

const latest = () =>
  withDb(async (c) =>
    (await c.query<Row>(`select a.id, stage, status, "questionIds", modules, answers, total, "rwScore", "mathScore" from "Attempt" a join "Test" t on t.id = a."testId" where t.slug = 'full-sat' order by "startedAt" desc limit 1`)).rows[0],
  );

async function answerModule(page: Page, correct: boolean) {
  const a = await latest();
  const m = a.modules[a.stage];
  const ids = a.questionIds.slice(m.from, m.to);
  const key = await withDb(async (c) => Object.fromEntries((await c.query(`select id, type, answer from "Question" where id = any($1)`, [ids])).rows.map((r) => [r.id, r])));
  await expect(page.locator(".nav-grid button")).toHaveCount(ids.length);
  for (let i = 0; i < ids.length; i++) {
    const q = key[ids[i]];
    if (q.type === "MCQ") await page.locator(".opt").nth(correct ? Number(q.answer) : (Number(q.answer) + 1) % 4).click();
    else await page.fill("#num-ans", correct ? q.answer : "99999");
    if (i < ids.length - 1) await page.click(".qnav .btn:not(.ghost)");
  }
  await expect(page.locator(".savestate")).toHaveText(/Saved/);
  return a;
}

async function nextModule(page: Page, stage: number) {
  await page.click(".qnav .btn.accent");
  await page.click(".modal .btn.accent");
  await expect.poll(async () => (await latest()).stage).toBe(stage);
  await expect(page.locator(".runbar b")).toBeVisible();
}

test("full SAT: four modules, adaptive routing, timeouts and scoring", async ({ page }) => {
  const check = await noPageErrors(page);
  await withDb((c) => c.query(`delete from "Attempt" where "testId" in (select id from "Test" where slug = 'full-sat')`));
  const fullId = await withDb(async (c) => (await c.query(`select id from "Test" where slug = 'full-sat'`)).rows[0].id as string);
  await loginStudent(page);
  await expect(page).toHaveURL(/cabinet$/);
  const start = page.locator(`form:has(input[name=testId][value="${fullId}"]) button`);
  await start.click();
  await expect(page).toHaveURL(/cabinet\/test\//);

  await expect(page.locator(".runbar b")).toContainText("Module 1 of 2");
  await expect(page.locator('.runbar button:has-text("Reference")')).toHaveCount(0);
  await answerModule(page, true);
  await nextModule(page, 1);
  let a = await latest();
  expect(a.modules[1].route, "all right in module 1 → harder module 2").toBe("hard");
  const locked = a.questionIds[0];
  const lockedAnswer = a.answers[locked];
  await expect(page.locator(".runbar b")).toContainText("Module 2 of 2");
  await answerModule(page, true);
  await nextModule(page, 2);
  a = await latest();
  expect(a.modules[2].section).toBe("MATH");
  expect(a.answers[locked]).toBe(lockedAnswer);

  await page.click('.runbar button:has-text("Reference")');
  expect(await page.locator(".refgrid .katex").count()).toBeGreaterThanOrEqual(10);
  await page.keyboard.press("Escape");
  await answerModule(page, false);

  // Let Math module 1 run out while away.
  await withDb((c) => c.query(`update "Attempt" set "endsAt" = now() - interval '40 seconds' where id = $1`, [a.id]));
  await page.reload();
  a = await latest();
  expect(a.stage).toBe(3);
  expect(a.modules[3].route, "all wrong in module 1 → easier module 2").toBe("easy");
  await answerModule(page, true);
  await page.click(".qnav .btn.accent");
  await page.click(".modal .btn.accent");
  await expect(page.locator(".score-big")).toBeVisible();
  a = await latest();
  expect(a.status).toBe("SUBMITTED");
  expect(a.rwScore).toBe(800);
  expect(a.mathScore).toBeLessThanOrEqual(640);
  await expect(page.locator('section.panel:has-text("Modules") tbody tr')).toHaveCount(4);

  // An abandoned attempt runs out every module and is scored.
  await page.goto("/en/cabinet");
  await start.click();
  await expect(page).toHaveURL(/cabinet\/test\//);
  const z = await latest();
  await withDb((c) => c.query(`update "Attempt" set "endsAt" = now() - interval '3 hours' where id = $1`, [z.id]));
  await page.reload();
  await expect(page.locator(".score-big")).toBeVisible();
  const z2 = await latest();
  expect(z2.status).toBe("SUBMITTED");
  check();
});

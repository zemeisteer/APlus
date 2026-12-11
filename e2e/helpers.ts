import { expect, type Page } from "@playwright/test";
import pg from "pg";
import { E2E_ADMIN } from "../scripts/e2e-db";

export { E2E_ADMIN };
export const DEMO_STUDENT = { phone: "+998901234567", password: "demo1234" };
export const DEMO_TEACHER = { email: "teacher@example.com", password: "demo-teacher-1" };

export async function loginStudent(page: Page, phone = DEMO_STUDENT.phone, password = DEMO_STUDENT.password) {
  await page.goto("/en/login");
  await page.fill("#l-phone", phone);
  await page.fill("#l-pw", password);
  await page.click("form:has(#l-phone) button[type=submit]");
}

export async function loginStaff(page: Page, email = E2E_ADMIN.email, password = E2E_ADMIN.password) {
  await page.goto("/en/admin/login");
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", password);
  await page.click("main button[type=submit]");
  await page.waitForLoadState("networkidle");
}

/** Direct database access for checks the page does not show (e.g. which answer is correct). */
export async function withDb<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: process.env.E2E_DATABASE_URL!.replace(/\?.*$/, "") });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

export const uniquePhone = () => "+99890" + String(Date.now()).slice(-7);

export async function noPageErrors(page: Page) {
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  return () => expect(errs, "browser errors").toEqual([]);
}

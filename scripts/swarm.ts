/**
 * "Many real people" test against a LOCAL server and a *_e2e database only.
 *
 *   E2E_DATABASE_URL=postgresql://...@localhost:5544/aplus_e2e npx tsx scripts/swarm.ts http://localhost:3100 1000 40
 *     arg 2: how many users to make (default 1000)
 *     arg 3: how many of them click through the site in real browsers, all at once (default 40)
 *
 * 1. Makes N random users (name, phone, password) and saves them to test-users.csv (git-ignored).
 * 2. The browser users each, at the same time: open the site, register on the sign-up tab by clicking,
 *    land in the cabinet, solve 3 practice questions, start the placement test, answer, finish it,
 *    open payments and settings, sign out, sign in again on the sign-in tab, sign out.
 * 3. The remaining users are created directly in the database with their own passwords.
 * Each simulated person gets its own client IP (X-Real-IP) so per-IP limits apply per person,
 * as they would behind the production proxy.
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { hashPassword } from "../src/lib/password";
import { randomBytes, randomInt } from "node:crypto";
import { chromium, type Browser } from "@playwright/test";

const base = process.argv[2] || "http://localhost:3100";
const N = Number(process.argv[3] || 1000);
const B = Math.min(N, Number(process.argv[4] || 40));
const dbUrl = process.env.E2E_DATABASE_URL || "";
if (!/_e2e$/.test(new URL(dbUrl).pathname.slice(1))) throw new Error("Refusing: E2E_DATABASE_URL must point at a *_e2e database");
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) throw new Error("Refusing: local server only");

const FIRST = ["Aziza", "Bekzod", "Dilnoza", "Jasur", "Madina", "Otabek", "Nilufar", "Sardor", "Kamola", "Javohir", "Malika", "Akmal", "Shahzoda", "Bobur", "Zarina", "Timur", "Gulnora", "Sherzod", "Laylo", "Islom"];
const LAST = ["Karimova", "Rahimov", "Tursunova", "Yusupov", "Aliyeva", "Saidov", "Nazarova", "Ismoilov", "Qodirova", "Ergashev"];
const pick = <T,>(a: T[]) => a[randomInt(a.length)];

export type TestUser = { name: string; phone: string; password: string };
function makeUsers(n: number): TestUser[] {
  const seen = new Set<string>();
  const out: TestUser[] = [];
  while (out.length < n) {
    const phone = "99890" + String(randomInt(1_000_000, 9_999_999));
    if (seen.has(phone)) continue;
    seen.add(phone);
    out.push({ name: `${pick(FIRST)} ${pick(LAST)}`, phone, password: randomBytes(9).toString("base64url") });
  }
  return out;
}
const fmt = (p: string) => `${p.slice(3, 5)} ${p.slice(5, 8)} ${p.slice(8, 10)} ${p.slice(10, 12)}`;

type Step = { user: number; step: string; ok: boolean; ms: number; err?: string };

async function person(browser: Browser, u: TestUser, i: number, log: Step[]) {
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": `10.9.${(i >> 8) & 255}.${i & 255}` }, locale: "uz-UZ" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const step = async (name: string, fn: () => Promise<void>) => {
    const t0 = Date.now();
    try {
      await fn();
      log.push({ user: i, step: name, ok: true, ms: Date.now() - t0 });
    } catch (e) {
      log.push({ user: i, step: name, ok: false, ms: Date.now() - t0, err: (e as Error).message.split("\n")[0].slice(0, 160) });
      throw e;
    }
  };
  try {
    await step("open site", async () => { await page.goto(`${base}/uz`); await page.locator("header .logo").waitFor(); });
    await step("register (click tab, fill, submit)", async () => {
      await page.click("a.hdr-cab");
      await page.waitForURL(/\/login/);
      await page.getByRole("tab", { name: "Ro‘yxatdan o‘tish" }).click();
      await page.fill("#r-name", u.name);
      await page.click("#r-phone");
      await page.keyboard.type(fmt(u.phone));
      await page.fill("#r-pw", u.password);
      await page.fill("#r-pw2", u.password);
      await page.click("form:has(#r-name) button[type=submit]");
      await page.waitForURL(/\/cabinet/);
    });
    await step("practice: 3 questions", async () => {
      await page.click('.cab-side a[href$="/cabinet/practice"]');
      await page.waitForURL(/practice/);
      for (let k = 0; k < 3; k++) {
        await page.locator(".sheet .stem").waitFor();
        if (await page.locator(".sheet .opt").count()) await page.locator(".sheet .opt").nth(randomInt(4)).click();
        else { await page.fill("#pr-num", String(randomInt(1, 100))); await page.click(".sheet .btn:not(.ghost)"); }
        await page.locator(".hq-foot .ex").waitFor();
        await page.click(".hq-foot button.accent");
        await page.locator(".hq-foot").waitFor({ state: "detached" });
      }
    });
    await step("timed test: start, answer, finish", async () => {
      await page.click('.cab-side a[href$="/cabinet"]');
      await page.waitForURL(/\/cabinet$/);
      await page.locator(".testrow form button").first().click();
      await page.waitForURL(/cabinet\/test\//);
      for (let k = 0; k < 3; k++) {
        await page.locator(".opt").nth(randomInt(4)).click();
        await page.keyboard.press("ArrowRight");
      }
      await page.click(".runbar button.accent, .runbar button:last-child");
      await page.click(".modal button.accent");
      await page.locator(".score-big").waitFor();
    });
    await step("payments + settings pages", async () => {
      await page.goto(`${base}/uz/cabinet/payments`);
      await page.locator(".cab-main").waitFor();
      await page.click('.cab-side a[href$="/cabinet/password"]');
      await page.locator(".profile-card").waitFor();
    });
    await step("sign out", async () => {
      await page.click(".cab-side form button[type=submit]");
      await page.waitForURL((url) => !/\/cabinet/.test(url.pathname));
    });
    await step("sign in again (sign-in tab)", async () => {
      await page.goto(`${base}/uz/login`);
      await page.click("#l-phone");
      await page.keyboard.type(fmt(u.phone));
      await page.fill("#l-pw", u.password);
      await page.click("form:has(#l-pw) button[type=submit]");
      await page.waitForURL(/\/cabinet/);
      await page.click(".cab-side form button[type=submit]");
      await page.waitForURL((url) => !/\/cabinet/.test(url.pathname));
    });
  } catch {
    // recorded in the log
  } finally {
    if (errors.length) log.push({ user: i, step: "browser errors", ok: false, ms: 0, err: errors[0].slice(0, 160) });
    await ctx.close();
  }
}

async function main() {
  const users = makeUsers(N);
  const file = path.resolve("test-users.csv");
  fs.writeFileSync(file, "name,phone,password\n" + users.map((u) => `${u.name},+${u.phone},${u.password}`).join("\n") + "\n");
  console.log(`saved ${N} users to ${file}`);

  const db = new pg.Client({ connectionString: dbUrl.replace(/\?.*$/, "") });
  await db.connect();
  await db.query(`DELETE FROM "RateLimit"`);
  // Everyone after the browser group goes straight into the database (own password each).
  const rest = users.slice(B);
  for (let s = 0; s < rest.length; s += 200) {
    const chunk = rest.slice(s, s + 200);
    const hashes = await Promise.all(chunk.map((u) => hashPassword(u.password)));
    const vals: string[] = [];
    const params: string[] = [];
    chunk.forEach((u, k) => {
      params.push(`sw${randomBytes(8).toString("hex")}`, u.name, u.phone, hashes[k]);
      const n = params.length;
      vals.push(`($${n - 3}, $${n - 2}, $${n - 1}, $${n}, now())`);
    });
    await db.query(`INSERT INTO "Student" (id, name, phone, "passwordHash", "createdAt") VALUES ${vals.join(",")}`, params);
  }
  console.log(`created ${rest.length} users in the database`);

  console.log(`${B} people use the site in real browsers at the same time…`);
  const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
  const log: Step[] = [];
  const t0 = Date.now();
  await Promise.all(users.slice(0, B).map((u, i) => person(browser, u, i, log)));
  await browser.close();
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const byStep: Record<string, { ok: number; fail: number; avgMs: number; maxMs: number }> = {};
  for (const l of log) {
    const s = (byStep[l.step] ??= { ok: 0, fail: 0, avgMs: 0, maxMs: 0 });
    if (l.ok) { s.avgMs = (s.avgMs * s.ok + l.ms) / (s.ok + 1); s.ok++; } else s.fail++;
    s.maxMs = Math.max(s.maxMs, l.ms);
  }
  for (const s of Object.values(byStep)) s.avgMs = Math.round(s.avgMs);
  const finished = new Set(log.filter((l) => l.step === "sign in again (sign-in tab)" && l.ok).map((l) => l.user)).size;
  console.log(JSON.stringify({ browserPeople: B, finishedWholeJourney: finished, seconds: +secs, steps: byStep }, null, 2));
  const fails = log.filter((l) => !l.ok);
  if (fails.length) console.log("first failures:", JSON.stringify(fails.slice(0, 8), null, 2));
  await db.end();
}

main().catch((e) => { console.error(e); process.exit(1); });

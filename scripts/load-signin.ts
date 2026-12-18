/**
 * Load test: N students sign in at the same moment (default 1000).
 * Runs ONLY against a "*_e2e" database and a local server (see playwright.config.ts for the e2e server):
 *   E2E_DATABASE_URL=postgresql://aplus:...@localhost:5432/aplus_e2e npx tsx scripts/load-signin.ts http://localhost:3100 1000
 *
 * 1. Creates N throw-away students (phones 99877xxxxxxx) with one shared test password.
 * 2. Opens the sign-in page once in a real browser to learn the server-action request shape.
 * 3. Replays that request N times at once, each from its own simulated client IP (X-Real-IP),
 *    and reports successes, failures and timings. Then checks the per-IP limit still holds.
 * 4. Deletes the throw-away students and their sessions.
 */
import pg from "pg";
import { hashPassword } from "../src/lib/password";
import { randomBytes } from "node:crypto";
import { chromium } from "@playwright/test";

const base = process.argv[2] || "http://localhost:3100";
const N = Number(process.argv[3] || 1000);
// Connections to the app at a time, as a reverse proxy (nginx) would keep; everyone still arrives at once and waits
// in the queue, and each person's time counts from the moment they all pressed "Sign in".
const CONN = Number(process.argv[4] || 64);
const dbUrl = process.env.E2E_DATABASE_URL || "";
const host = new URL(base).hostname;
if (!/_e2e$/.test(new URL(dbUrl).pathname.slice(1))) throw new Error("Refusing: E2E_DATABASE_URL must point at a *_e2e database");
if (!["localhost", "127.0.0.1"].includes(host)) throw new Error("Refusing: load test runs against a local server only");

const PREFIX = "99877";
const phoneOf = (i: number) => PREFIX + String(i).padStart(7, "0");
const fmt = (p: string) => `+998 ${p.slice(3, 5)} ${p.slice(5, 8)} ${p.slice(8, 10)} ${p.slice(10, 12)}`;

async function main() {
  const db = new pg.Client({ connectionString: dbUrl.replace(/\?.*$/, "") });
  await db.connect();
  const password = "Load-" + randomBytes(6).toString("hex");
  const hash = await hashPassword(password);
  await db.query(`DELETE FROM "Student" WHERE phone LIKE '${PREFIX}%'`);
  const values: string[] = [];
  const params: string[] = [];
  for (let i = 0; i < N; i++) {
    params.push(`lt${i}-${randomBytes(4).toString("hex")}`, `Load ${i}`, phoneOf(i));
    values.push(`($${params.length - 2}, $${params.length - 1}, $${params.length}, '${hash}', now())`);
    if (values.length === 500 || i === N - 1) {
      await db.query(`INSERT INTO "Student" (id, name, phone, "passwordHash", "createdAt") VALUES ${values.join(",")}`, params);
      values.length = 0;
      params.length = 0;
    }
  }
  await db.query(`DELETE FROM "RateLimit"`);
  console.log(`created ${N} students`);

  // Learn the exact request the sign-in form sends.
  const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
  const page = await browser.newPage();
  await page.goto(`${base}/en/login`);
  let captured: { headers: Record<string, string>; body: string } | null = null;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.headers()["next-action"] && !captured) captured = { headers: r.headers(), body: r.postData() || "" };
  });
  await page.fill("#l-phone", phoneOf(0).slice(3));
  await page.fill("#l-pw", password);
  await page.click("form:has(#l-pw) button[type=submit]");
  await page.waitForURL(/cabinet/);
  await browser.close();
  if (!captured) throw new Error("could not capture the sign-in request");
  const cap = captured as { headers: Record<string, string>; body: string };
  const phoneInBody = cap.body.includes(fmt(phoneOf(0))) ? fmt(phoneOf(0)) : phoneOf(0).slice(3);
  await db.query(`DELETE FROM "RateLimit"`);
  await db.query(`DELETE FROM "Session" WHERE "userId" IN (SELECT id FROM "Student" WHERE phone LIKE '${PREFIX}%')`);

  const headers = Object.fromEntries(Object.entries(cap.headers).filter(([k]) => !["content-length", "cookie", "host"].includes(k)));
  let inFlight = 0;
  const waiting: (() => void)[] = [];
  async function slot<T>(run: () => Promise<T>): Promise<T> {
    if (inFlight >= CONN) await new Promise<void>((ok) => waiting.push(ok));
    inFlight++;
    try { return await run(); } finally { inFlight--; waiting.shift()?.(); }
  }
  async function signIn(i: number, ip: string) {
    const t0 = performance.now();
    return slot(() => send(i, ip, t0));
  }
  async function send(i: number, ip: string, t0: number) {
    try {
      const r = await fetch(`${base}/en/login`, {
        method: "POST",
        redirect: "manual",
        headers: { ...headers, "x-real-ip": ip },
        body: cap.body.split(phoneInBody).join(phoneInBody === fmt(phoneOf(0)) ? fmt(phoneOf(i)) : phoneOf(i).slice(3)),
      });
      const ok = (r.headers.get("set-cookie") || "").length > 0 && !!r.headers.get("x-action-redirect");
      await r.arrayBuffer();
      return { ok, status: r.status, ms: performance.now() - t0 };
    } catch (e) {
      const c = (e as { cause?: { code?: string; message?: string } }).cause;
      return { ok: false, status: 0, ms: performance.now() - t0, err: c?.code || c?.message || (e as Error).message };
    }
  }

  console.log(`signing in ${N} students at once (through ${CONN} connections, like a proxy)…`);
  const t0 = performance.now();
  const res = await Promise.all(Array.from({ length: N }, (_, i) => signIn(i, `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`)));
  const total = performance.now() - t0;
  const ms = res.map((r) => r.ms).sort((a, b) => a - b);
  const pct = (p: number) => Math.round(ms[Math.min(ms.length - 1, Math.floor((p / 100) * ms.length))]);
  const ok = res.filter((r) => r.ok).length;
  const statuses: Record<string, number> = {};
  for (const r of res) statuses[r.status] = (statuses[r.status] || 0) + 1;
  const errs: Record<string, number> = {};
  for (const r of res) if ("err" in r && r.err) errs[String(r.err)] = (errs[String(r.err)] || 0) + 1;
  if (Object.keys(errs).length) console.log("client errors:", errs);
  const sessions = (await db.query(`SELECT count(*)::int AS n FROM "Session" WHERE "userId" IN (SELECT id FROM "Student" WHERE phone LIKE '${PREFIX}%')`)).rows[0].n;
  console.log(JSON.stringify({ users: N, signedIn: ok, failed: N - ok, sessionsInDb: sessions, statuses, totalSeconds: +(total / 1000).toFixed(1), p50ms: pct(50), p95ms: pct(95), maxMs: Math.round(ms[ms.length - 1]) }, null, 2));

  // The same flood from ONE address must be cut off by the per-IP limit (20 tries / 15 min).
  await db.query(`DELETE FROM "RateLimit"`);
  const one = await Promise.all(Array.from({ length: 60 }, (_, i) => signIn(i, "10.255.255.1")));
  console.log(JSON.stringify({ sameIpAttempts: 60, sameIpSignedIn: one.filter((r) => r.ok).length, expectedAtMost: 20 }));

  await db.query(`DELETE FROM "Session" WHERE "userId" IN (SELECT id FROM "Student" WHERE phone LIKE '${PREFIX}%')`);
  await db.query(`DELETE FROM "Student" WHERE phone LIKE '${PREFIX}%'`);
  await db.query(`DELETE FROM "RateLimit"`);
  await db.end();
}

main().catch((e) => { console.error(e); process.exit(1); });

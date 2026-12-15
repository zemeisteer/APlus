/**
 * Wipes and refills the browser-test database. Refuses to touch any database whose name does not end in "_e2e".
 */
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import pg from "pg";

export const E2E_ADMIN = { email: "admin@example.com", password: "e2e-admin-pass-1" };

export async function prepareE2eDb(url: string) {
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!/_e2e$/.test(name)) throw new Error(`Refusing to reset "${name}": the browser-test database name must end in _e2e`);
  const c = new pg.Client({ connectionString: url.replace(/\?.*$/, "") });
  await c.connect();
  await c.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await c.end();
  const env = { ...process.env, DATABASE_URL: url };
  const run = (cmd: string, extra: Record<string, string> = {}) => execSync(cmd, { env: { ...env, ...extra }, stdio: "pipe" });
  run("npx prisma migrate deploy");
  run("npx tsx prisma/seed.ts", { SEED_DEMO: "1", NODE_ENV: "test" });
  // Server-side data cache from an earlier run may hold rows of another database.
  rmSync(".next/cache/fetch-cache", { recursive: true, force: true });
  run(`npx tsx scripts/create-admin.ts --email ${E2E_ADMIN.email} --name "E2E Admin"`, { ADMIN_PASSWORD: E2E_ADMIN.password });
}

if (process.argv[1]?.endsWith("e2e-db.ts")) {
  prepareE2eDb(process.env.E2E_DATABASE_URL || "").then(() => console.log("e2e database ready"), (e) => { console.error(e.message); process.exit(1); });
}

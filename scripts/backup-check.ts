/**
 * Restore test for a backup made by scripts/backup.ts. Run it where the PRIVATE key is (not on the web server):
 *   RESTORE_CHECK_URL=postgresql://user:pass@localhost:5432/postgres npm run backup:check -- aplus-2026-12-15T03-17-00.tar.gpg
 * Decrypts the file, restores it into a new temporary database, compares every table's row count with the
 * counts saved at backup time, then drops the temporary database. Exit code 0 only when all counts match.
 */
import "dotenv/config";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Pass the .tar.gpg file to check");
  const admin = process.env.RESTORE_CHECK_URL;
  if (!admin) throw new Error("RESTORE_CHECK_URL is not set (a Postgres where a temporary database may be created)");
  const work = mkdtempSync(path.join(tmpdir(), "aplus-restore-"));
  const name = `aplus_restore_check_${Date.now()}`;
  const root = new pg.Client({ connectionString: admin.replace(/\?.*$/, "") });
  await root.connect();
  try {
    execFileSync("gpg", ["--batch", "--yes", "--output", path.join(work, "backup.tar"), "--decrypt", file], { stdio: ["inherit", "inherit", "inherit"] });
    execFileSync("tar", ["-xf", path.join(work, "backup.tar"), "-C", work]);
    const saved = JSON.parse(readFileSync(path.join(work, "counts.json"), "utf8")) as { createdAt: string; counts: Record<string, number> };

    await root.query(`CREATE DATABASE ${name}`);
    const url = new URL(admin);
    url.pathname = `/${name}`;
    url.search = "";
    const r = spawnSync("pg_restore", ["--no-owner", "--no-privileges", "--exit-on-error", "--dbname", url.toString(), path.join(work, "db.dump")], { stdio: "inherit" });
    if (r.status !== 0) throw new Error("pg_restore failed");

    const c = new pg.Client({ connectionString: url.toString() });
    await c.connect();
    let bad = 0;
    for (const [t, want] of Object.entries(saved.counts)) {
      const got = Number((await c.query(`SELECT count(*) FROM public."${t.replace(/"/g, '""')}"`)).rows[0].count);
      const ok = got === want;
      if (!ok) bad++;
      console.log(`${ok ? "ok  " : "DIFF"} ${t.padEnd(24)} ${String(got).padStart(8)} / ${want}`);
    }
    await c.end();
    if (bad) throw new Error(`${bad} table(s) differ`);
    console.log(`Restore check PASSED: backup from ${saved.createdAt}, ${Object.keys(saved.counts).length} tables.`);
  } finally {
    await root.query(`DROP DATABASE IF EXISTS ${name}`).catch(() => {});
    await root.end();
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(`Restore check FAILED: ${e.message || e}`);
  process.exit(1);
});

/**
 * Encrypted, off-site database backup.
 *   npm run backup
 *
 * 1. Counts the rows of every table and dumps the database from the same snapshot (pg_dump --snapshot),
 *    so the counts describe exactly what is in the dump.
 * 2. Packs dump + counts into one .tar and encrypts it with GPG to BACKUP_GPG_RECIPIENT (a PUBLIC key:
 *    the server can make backups but cannot read them).
 * 3. Uploads it to S3-compatible storage (Cloudflare R2, etc.) with curl's AWS signature support,
 *    when BACKUP_S3_* is set; otherwise leaves it in BACKUP_DIR.
 * Refuses to run when pg_dump's major version differs from the server's.
 * Keep 30 days with a lifecycle rule on the bucket (see docs/backups.md).
 */
import "dotenv/config";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set`);
  return v;
};
const dbUrl = need("DATABASE_URL").replace(/\?.*$/, "");
const recipient = need("BACKUP_GPG_RECIPIENT");
const outDir = process.env.BACKUP_DIR || "backups";

async function main() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const work = mkdtempSync(path.join(tmpdir(), "aplus-backup-"));
  try {
    const c = new pg.Client({ connectionString: dbUrl });
    await c.connect();
    const server = Number((await c.query("SHOW server_version_num")).rows[0].server_version_num);
    const tool = Number(/(\d+)\./.exec(execFileSync("pg_dump", ["--version"]).toString())![1]);
    if (Math.floor(server / 10000) !== tool) throw new Error(`pg_dump ${tool} does not match server ${Math.floor(server / 10000)}: install the matching postgresql-client`);

    // One snapshot for the counts and the dump.
    await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const snap = (await c.query("SELECT pg_export_snapshot() AS s")).rows[0].s as string;
    const tables = (await c.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`)).rows.map((r) => r.tablename as string);
    const counts: Record<string, number> = {};
    for (const t of tables) counts[t] = Number((await c.query(`SELECT count(*) FROM public."${t.replace(/"/g, '""')}"`)).rows[0].count);
    const dump = path.join(work, "db.dump");
    const r = spawnSync("pg_dump", ["--format=custom", "--no-owner", "--no-privileges", `--snapshot=${snap}`, "--file", dump, dbUrl], { stdio: ["ignore", "inherit", "inherit"] });
    await c.query("COMMIT");
    await c.end();
    if (r.status !== 0) throw new Error("pg_dump failed");
    writeFileSync(path.join(work, "counts.json"), JSON.stringify({ createdAt: new Date().toISOString(), server, counts }, null, 2));

    const tar = path.join(work, "backup.tar");
    execFileSync("tar", ["-cf", tar, "-C", work, "db.dump", "counts.json"]);
    mkdirSync(outDir, { recursive: true });
    const name = `aplus-${stamp}.tar.gpg`;
    const enc = path.join(outDir, name);
    execFileSync("gpg", ["--batch", "--yes", "--trust-model", "always", "--recipient", recipient, "--output", enc, "--encrypt", tar]);
    console.log(`Encrypted backup: ${enc} (${Math.round(statSync(enc).size / 1024)} KB, ${tables.length} tables)`);

    const endpoint = process.env.BACKUP_S3_ENDPOINT;
    if (endpoint) {
      const bucket = need("BACKUP_S3_BUCKET");
      const key = need("BACKUP_S3_ACCESS_KEY_ID");
      const secret = need("BACKUP_S3_SECRET_ACCESS_KEY");
      const region = process.env.BACKUP_S3_REGION || "auto";
      const url = `${endpoint.replace(/\/$/, "")}/${bucket}/daily/${name}`;
      // The key pair goes in through stdin (curl --config), never on the command line where `ps` would show it.
      const up = spawnSync("curl", ["--fail", "--silent", "--show-error", "--aws-sigv4", `aws:amz:${region}:s3`, "--config", "-", "--output", "/dev/null", "--upload-file", enc, url], {
        input: `user = "${key}:${secret}"\n`,
        stdio: ["pipe", "inherit", "inherit"],
      });
      if (up.status !== 0) throw new Error("upload failed");
      console.log(`Uploaded to ${bucket}/daily/${name}`);
      if (process.env.BACKUP_KEEP_LOCAL !== "true") rmSync(enc);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(`Backup FAILED: ${e.message || e}`);
  process.exit(1);
});

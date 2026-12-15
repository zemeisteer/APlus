# Backups

`npm run backup` makes an encrypted copy of the whole database and sends it off the server.
`npm run backup:check -- <file>` proves a backup can be restored.

## How it works

1. Row counts of every table are taken, and `pg_dump` dumps the database **from the same snapshot**,
   so the counts describe exactly what is in the dump.
2. Dump + counts are packed into one file and encrypted with GPG to a **public** key
   (`BACKUP_GPG_RECIPIENT`). The server can make backups but cannot read them; the private key lives
   with the owner (and a second safe copy, e.g. a USB stick in a safe).
3. The file is uploaded to S3-compatible storage (Cloudflare R2 recommended) under `daily/`.
4. The script stops if `pg_dump`'s major version differs from the database server's
   (install the matching `postgresql-client-NN`).

## One-time setup

1. **Key pair (on the owner's computer, not the server):**
   ```bash
   gpg --quick-gen-key "A+ Academy backups <backups@your-domain>" default default never
   gpg --armor --export backups@your-domain > aplus-backups.pub.asc
   ```
   Keep the private key safe and export a copy of it (`gpg --armor --export-secret-keys ...`) to offline storage.
   Without it the backups cannot be opened.
2. **On the server:** `gpg --import aplus-backups.pub.asc`, then set `BACKUP_GPG_RECIPIENT=backups@your-domain`.
3. **Storage:** create an R2 bucket (e.g. `aplus-backups`) and an API token with *Object Read & Write* for that
   bucket only. Set `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`
   in the server environment (never in git).
4. **Keep 30 days:** in the bucket settings add a lifecycle rule: prefix `daily/`, delete objects after 30 days.
5. **Daily run** (server crontab, 03:17 Tashkent time if the server clock is UTC+5):
   ```
   17 3 * * * cd /path/to/app && npm run backup >> /var/log/aplus-backup.log 2>&1
   ```

## Restore test (monthly, and after any change to the database setup)

On a computer that has the private key and a Postgres where a temporary database may be created:
```bash
RESTORE_CHECK_URL=postgresql://user:pass@localhost:5432/postgres npm run backup:check -- aplus-2026-12-15T03-17-00.tar.gpg
```
It decrypts, restores into a temporary database, compares every table's row count with the counts saved at
backup time, and drops the temporary database. `Restore check PASSED` means the backup is usable.

## Restoring for real

1. Stop the app.
2. `gpg --output backup.tar --decrypt <file>` and `tar -xf backup.tar` (gives `db.dump` and `counts.json`).
3. Restore into an **empty** database: `pg_restore --no-owner --no-privileges --dbname "$DATABASE_URL" db.dump`.
   Never restore over a database that still has data: create a new one and point `DATABASE_URL` at it.
4. `npx prisma migrate deploy` (applies any migration newer than the backup), start the app.

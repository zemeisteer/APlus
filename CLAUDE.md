# A+ Academy — notes for Claude

SAT prep centre site: public pages, student cabinet (practice, timed tests, payments) and a staff admin panel.
Next.js 16 App Router + Prisma 7 + PostgreSQL. UI text in Uzbek (Latin script only), English and Russian.

## Working with the owner

- The owner ("boss") reads Uzbek, Latin script. Answer plainly and briefly; when the owner must do something
  (set a server value, run a command, click in a dashboard), give exact steps.
- Code, comments and commit messages are in English.
- Never type the owner's passwords, never ask for keys in chat. Keys live only in server environment variables
  and are listed by name in `.env.example`.
- Work on the branch the owner names. Do not merge, push to `main`, open a PR or deploy without the owner's go-ahead.

## Commands

```bash
npm run dev                   # local dev (needs .env: DATABASE_URL, APP_SECRET, COOKIE_SECURE="false")
npx tsc --noEmit -p .         # types
npm test                      # vitest (src/**/*.test.ts)
npm run build                 # prisma generate + next build
E2E_DATABASE_URL=postgresql://.../aplus_e2e npm run e2e   # Playwright; wipes and seeds the *_e2e database; build first
npm run db:migrate            # new migration (dev). Never edit an existing migration.
npm run backup / backup:check # see docs/backups.md
npm run admin:create -- --email … --name …   # staff account (password via ADMIN_PASSWORD or prompt)
npm run admin:reset-2fa -- --email …         # lost phone
```

## Layout

- `src/app/[locale]/(site)` public site + cabinet; `src/app/[locale]/admin/(panel)` admin; `src/app/api` routes.
- `src/actions/*` server actions. Every action checks the signed-in user and permission itself
  (`staff()`, `need(area)`, `office()` in `admin.ts`; `getStudent()` for students). Anything exported from a
  `"use server"` file can be called from a browser — never export a helper that trusts its arguments
  (e.g. "sign this user in"); put those in `src/lib` (see `src/lib/staff-login.ts`).
- `src/lib/staff.ts` roles → areas (`ACCESS`), `requireArea` (404 when not allowed), `audit()`.
- `src/lib/i18n/dict.ts` (site) and `dict-admin.ts` (admin): `key: [uz, en, ru]`. Privacy text: `i18n/privacy.ts`.

## Security rules in this codebase (keep them true)

- `APP_SECRET` (32+ chars) is required; `src/instrumentation-node.ts` refuses to start without it. No default secrets in code.
- Cookies: httpOnly, sameSite=lax, Secure unless `COOKIE_SECURE=false` (local http only). Sessions are DB rows
  (`Session`, token stored as SHA-256). Staff: 12 h, extended by the panel heartbeat (`/api/admin/ping`).
- Email codes: HMAC with APP_SECRET, 3 minutes, newest only, attempt counted atomically before comparing, max 5.
- Staff 2FA (TOTP): secret AES-256-GCM (`src/lib/crypto.ts`), code reuse blocked (`totpLastStep`), remembered device
  bound to user + secret, email reset never signs a 2FA account in.
- Rate limits in Postgres (`src/lib/rate-limit.ts`, limits in `LIMITS`). Client IP = `X-Real-IP` or the last
  `X-Forwarded-For` entry: production must sit behind a reverse proxy that sets them.
- Public form: signed form-time stamp, honeypot, no links (`src/lib/form-guard.ts`).
- Uploads: magic-byte sniffing, no SVG, every image re-encoded to WebP (`src/lib/images.ts`); PDFs must start `%PDF-`.
  Private files (receipts) only for payments staff or the owner, else 404.
- Payments (Click/Payme) fail closed without keys and are exactly-once (conditional `updateMany`).
- Headers in `next.config.ts`: HSTS, CSP baseline, COOP, nosniff, frame SAMEORIGIN.
- Demo seed refuses `NODE_ENV=production`; `db:reset` refuses non-local databases. Never wipe production.
- Schema changes on tables with rows: add the column optional (or with a default) → fill → make required.
- Every security fix gets a regression test (`e2e/security.spec.ts`, `src/lib/*.test.ts`).

## Tests

- e2e tests import `test` from `e2e/fixtures.ts` (clears rate-limit counters before each test; `humanPause` for
  the 3-second public-form rule). Test-only keys are in `e2e/keys.ts` and `playwright.config.ts`.
- Images in tests must be real, decodable pictures (the server re-encodes them).

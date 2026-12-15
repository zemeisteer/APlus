# A+ Academy — SAT platform

Next.js 16 + PostgreSQL rebuild of the "SAT o‘quv platformasi" demo. Uzbek (Latin), English and Russian.

## Run locally

```bash
cp .env.example .env            # set DATABASE_URL and APP_SECRET (openssl rand -hex 32); add COOKIE_SECURE="false" for local http
docker compose up -d            # or use any PostgreSQL 14+
npm install
npx prisma migrate deploy       # create tables
npm run db:seed                 # site content: courses, teachers, results, question bank, tests
# optional sample data: SEED_DEMO=1 npm run db:seed
#   students: password demo1234 (e.g. +998 90 123 45 67); teacher: teacher@example.com / demo-teacher-1
npm run admin:create -- --email you@example.com --name "Your Name"   # prompts for a password
# a teacher account from the command line: add --role teacher (or create staff in Admin → Staff)
npm run dev                     # http://localhost:3000
```

Checks: `npm run lint` (TypeScript), `npm test` (unit tests), `npm run build`.

Browser tests (Playwright) use their own database, which they wipe; its name must end in `_e2e`:

```bash
createdb aplus_e2e                     # or: docker compose exec db createdb -U aplus aplus_e2e
npm run build
E2E_DATABASE_URL=postgresql://user:pass@localhost:5432/aplus_e2e npm run e2e
```

They cover the public pages, sign-up, practice, classic and full-format tests, the admin panel, teacher access, payments (card receipt review, Click and Payme callbacks with test keys), email-code password reset, and phone-width (390 px) layouts. If Playwright cannot find its browser, set `PW_CHROMIUM_PATH`.

## What is where

| Path | |
|---|---|
| `prisma/schema.prisma` | Students, staff (admins and teachers), groups, sessions, courses, teachers, showcase results, questions (+ images), tests, attempts, practice answers, daily activity, applications, audit log, settings |
| `src/app/[locale]/` | Public pages, `login`, `cabinet` (dashboard, practice, test runner/result), `admin` |
| `src/actions/` | Server actions: `public`, `student`, `test`, `practice`, `admin`, `payments`, `account` (email codes) |
| `src/lib/pay/` | Click and Payme handlers, provider config, shared paid/announce helpers |
| `src/app/api/pay/` | Click and Payme callback endpoints |
| `src/lib/` | `auth` (DB sessions, bcrypt), `staff` (roles, group scope, audit), `i18n` (translations), `scoring`, `modular` (adaptive modules), `tests` (attempt lifecycle), `activity` (streaks, statuses), `question-import` + `csv`, `dates` (Tashkent days) |
| `e2e/` | Playwright browser tests |
| `src/proxy.ts` | Redirects `/` to `/uz`, `/en` or `/ru` |

## How it works

- **Logins.** Students: phone + password (self sign-up, or an admin creates the account and hands out a one-time temporary password the student must change). Staff: email + password. The first administrator is created with `npm run admin:create`; after that, administrators add staff in Admin → Staff (temporary password, changed at first sign-in).
- **Roles.** Administrators manage everything. Teachers see only the students and activity of the groups assigned to them, and can add to the question bank; every other admin page answers 404 for them. Disabling a staff account ends its sessions; the last active administrator cannot be disabled or demoted. Sign-ins and every change are written to the audit log. Sessions are random tokens in httpOnly cookies, stored hashed in the `Session` table. Failed logins are throttled (8 per 15 minutes per phone/email and IP, per server process).
- **Tests.** Starting a test creates an `Attempt` with a server-side deadline and a frozen question order. The browser gets questions without answers; answers autosave; the server scores on submit or when time runs out (30 s grace). Score estimate per section: `200 + round(correct/count × 60) × 10`.
- **Full SAT format** (a per-test switch): Reading & Writing module 1 and 2, then Math module 1 and 2, each with its own timer (default 27 questions/32 min and 22 questions/35 min). Module 1 mixes difficulties; module 2 is drawn from the harder questions when the student got 60 % or more of module 1 right, from the easier ones otherwise. A finished module is locked. A module left to run out closes at its deadline and the next one's clock starts then, so an abandoned test runs out and is scored. On the easier route the section estimate tops out at 640. Smaller banks give shorter modules at the same pace. Math modules have the formula reference sheet and, when `DESMOS_API_KEY` is set, a Desmos graphing calculator (also in practice). It loads only when opened and keeps its work between questions of a module.
- **Question bank.** Difficulty and topic per question, an optional image (PNG/JPG/WEBP/GIF up to 2 MB, stored in the database), and math written as `\( x^2 \)` inline or `\[ … \]` on its own line (KaTeX); a plain `$` stays a dollar sign. Bulk import from CSV (template in Admin → Question bank → Import): every row is checked first and nothing is imported if any row is wrong.
- **Activity.** Every practice answer and every submitted test adds to `ActivityDay` (one row per student per Tashkent day). This feeds the calendar, streaks, KPIs and admin statuses: **Active** ≤ 3 days since last activity, **Slowing** 4–10, **Inactive** > 10 or never.
- **Questions** are archived instead of deleted so old attempt reviews stay intact.

- **Payments** (student area → Payments). A student picks a course, the number of months and a method:
  - **Card transfer**: switched on by entering a card number in Admin → Settings. The student copies the card number and the exact amount, pays from any banking app and uploads a screenshot of the receipt. An administrator opens the receipt in Admin → Payments and approves it or rejects it with a reason, which the student sees. Receipts are private: only administrators and the student who sent them can open them.
  - **Click** and **Payme**: switched on by their keys in the server environment (see `.env.example`). The student is sent to the provider's checkout, and the provider calls back `/api/pay/click/prepare` + `/api/pay/click/complete` (Click SHOP API, md5-signed) or `/api/pay/payme` (Payme Merchant API, JSON-RPC, Basic auth, account field `order_id`). The handlers check the signature, order and amount, are safe against repeated calls, and Payme cancellations after payment mark the payment refunded.
  - **Cash** at the center: recorded by an administrator in Admin → Payments.
  Every approval, rejection and cash entry is written to the audit log. Admin → Settings → Connections shows which providers are connected, never their keys.
- **Email codes.** Students can add an email in Account settings and confirm it with a 6-digit code; then "Forgot password?" on the sign-in page sends a reset code to it. Staff reset by their account email. Codes last 15 minutes, allow 5 tries, can be resent after 60 s (5 per hour), and are stored only as salted hashes. The reset page answers the same whether or not an email is registered. Needs any SMTP service (`SMTP_*`); in development without SMTP the email is printed to the server console.
- **Telegram alerts.** With `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`, staff get a message for each new application, each card receipt and each Click/Payme payment. Create a bot with @BotFather, add it to a staff group, and put the group id in `TELEGRAM_CHAT_ID`.
- **Brand.** Admin → Settings → Logo and colours: upload a logo (shown in the header, footer and as the browser icon) and choose the accent and dark colours.

- **Speed.** Settings, courses, teachers, showcase results and the home page numbers are cached on the server; staff edits refresh them at once, and they refresh on their own every 5 minutes. Only Latin font files are preloaded (Cyrillic loads on Russian pages), KaTeX styles load only on pages with math, and the calculator script loads only when opened. Security headers (nosniff, frame denial, referrer and permissions policies) are set for every page.

## Keys and secrets

Every key lives in server environment variables only (see `.env.example`). Nothing secret is written into the page or the browser bundle. The one exception is the Desmos key, which Desmos designed as a public browser key.

## Backups

`npm run backup` makes a GPG-encrypted dump and uploads it to S3-compatible storage (e.g. Cloudflare R2);
`npm run backup:check -- <file>` restores it into a temporary database and compares row counts. See `docs/backups.md`.

## Rate limits

Sign-in, sign-up, email codes, the application form and the admin AI helper are rate-limited in the database (`RateLimit` table), so every server process shares one count. The visitor's IP is taken from `X-Real-IP`, else the last `X-Forwarded-For` entry: run the site behind a reverse proxy (nginx, Caddy, the host's load balancer) that sets one of them. Without a proxy, a visitor could choose their own IP. The application form also has a hidden field, a signed "page opened at" time (posts under 3 seconds are dropped) and refuses links.

## Not included yet (each needs the owner's go-ahead)

Deployment, SMS sign-in codes (email codes are used instead), and real provider accounts: SMTP, Telegram bot, Click/Payme merchant keys, Desmos key.

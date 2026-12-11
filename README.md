# A+ Academy — SAT platform

Next.js 16 + PostgreSQL rebuild of the "SAT o‘quv platformasi" demo. Uzbek (Latin), English and Russian.

## Run locally

```bash
cp .env.example .env            # set DATABASE_URL
docker compose up -d            # or use any PostgreSQL 14+
npm install
npx prisma migrate deploy       # create tables
npm run db:seed                 # site content: courses, teachers, results, question bank, tests
# optional sample students/activity: SEED_DEMO=1 npm run db:seed   (student password: demo1234)
npm run admin:create -- --email you@example.com --name "Your Name"   # prompts for a password
npm run dev                     # http://localhost:3000
```

Checks: `npm run lint` (TypeScript), `npm test` (unit tests), `npm run build`.

## What is where

| Path | |
|---|---|
| `prisma/schema.prisma` | Students, admins, sessions, courses, teachers, showcase results, questions, tests, attempts, practice answers, daily activity, applications, settings |
| `src/app/[locale]/` | Public pages, `login`, `cabinet` (dashboard, practice, test runner/result), `admin` |
| `src/actions/` | Server actions: `public`, `student`, `test`, `practice`, `admin` |
| `src/lib/` | `auth` (DB sessions, bcrypt), `i18n` (translations), `scoring`, `activity` (streaks, statuses), `tests` (attempt lifecycle), `dates` (Tashkent days) |
| `src/proxy.ts` | Redirects `/` to `/uz`, `/en` or `/ru` |

## How it works

- **Logins.** Students: phone + password (self sign-up, or an admin creates the account and hands out a one-time temporary password the student must change). Admins: email + password created with `npm run admin:create`. Sessions are random tokens in httpOnly cookies, stored hashed in the `Session` table. Failed logins are throttled (8 per 15 minutes per phone/email and IP, per server process).
- **Tests.** Starting a test creates an `Attempt` with a server-side deadline and a frozen question order. The browser gets questions without answers; answers autosave; the server scores on submit or when time runs out (30 s grace). Score estimate per section: `200 + round(correct/count × 60) × 10`.
- **Activity.** Every practice answer and every submitted test adds to `ActivityDay` (one row per student per Tashkent day). This feeds the calendar, streaks, KPIs and admin statuses: **Active** ≤ 3 days since last activity, **Slowing** 4–10, **Inactive** > 10 or never.
- **Questions** are archived instead of deleted so old attempt reviews stay intact.

## Not included yet (step 5)

Logo and brand colours, Click/Payme payments, Telegram alerts for new applications, deployment, SMS login codes.

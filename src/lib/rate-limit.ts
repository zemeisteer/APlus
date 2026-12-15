import "server-only";
import { headers } from "next/headers";
import { db } from "./db";

const MIN = 60_000;

/** Limits from CORE_RULES. Each is [max requests, window]. */
export const LIMITS = {
  signinPair: [5, 15 * MIN], // one IP + one account
  signinIp: [20, 15 * MIN],
  signinAccount: [10, 15 * MIN],
  signup: [5, 15 * MIN],
  codeVerify: [5, 15 * MIN],
  codeSendIp: [10, 15 * MIN],
  apply: [5, 15 * MIN],
  ai: [25, 15 * MIN], // per admin
  keys: [10, 15 * MIN], // integration-key changes (each needs a 2FA code), per admin
} as const satisfies Record<string, readonly [number, number]>;
export type LimitName = keyof typeof LIMITS;

/**
 * The visitor's IP. The site runs behind a reverse proxy that sets X-Real-IP or appends to X-Forwarded-For,
 * so the proxy-added value (X-Real-IP, else the LAST X-Forwarded-For entry) is used: a client cannot fake it.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const real = h.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",").pop()!.trim().slice(0, 64) || "unknown";
  return "unknown";
}

/**
 * Counts one request for each key and tells whether any of them went over its limit.
 * Atomic in the database, so parallel requests and several server processes share one count.
 */
export async function overLimit(...checks: [LimitName, string][]): Promise<boolean> {
  let over = false;
  for (const [name, id] of checks) {
    const [max, win] = LIMITS[name];
    // Prisma stores UTC in "timestamp without time zone" columns.
    const rows = await db.$queryRaw<{ count: number }[]>`
      INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${`${name}:${id}`}, 1, (now() AT TIME ZONE 'UTC') + ${win} * interval '1 millisecond')
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "RateLimit"."resetAt" <= (now() AT TIME ZONE 'UTC') THEN 1 ELSE "RateLimit"."count" + 1 END,
        "resetAt" = CASE WHEN "RateLimit"."resetAt" <= (now() AT TIME ZONE 'UTC') THEN EXCLUDED."resetAt" ELSE "RateLimit"."resetAt" END
      RETURNING "count"`;
    if (Number(rows[0]?.count) > max) over = true;
  }
  if (Math.random() < 0.01) await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
  return over;
}

/** Forgets the counts for these keys (after a successful sign-in, never for the IP-only key). */
export async function resetLimit(...checks: [LimitName, string][]) {
  await db.rateLimit.deleteMany({ where: { key: { in: checks.map(([n, id]) => `${n}:${id}`) } } });
}

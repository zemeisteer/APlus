import "server-only";
import { cookies } from "next/headers";
import { timingSafeEqual, createHash } from "node:crypto";
import { db } from "./db";
import { hmac } from "./secrets";
import { decrypt } from "./crypto";
import { matchTotp } from "./totp";

const CHALLENGE = "aplus_2fa";
const REMEMBER = "aplus_rd";
const CHALLENGE_MS = 5 * 60_000;
const REMEMBER_MS = 30 * 864e5;
const secure = () => process.env.COOKIE_SECURE !== "false";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Binds a cookie to the current 2FA secret: a new secret (re-enrolment or reset) voids it. */
const secretTag = (box: string | null) => createHash("sha256").update(box ?? "").digest("hex").slice(0, 16);

function signed(purpose: string, parts: string[]) {
  return [...parts, hmac(purpose, parts.join("."))].join(".");
}
function opened(purpose: string, value: string | undefined, n: number): string[] | null {
  const p = (value ?? "").split(".");
  if (p.length !== n + 1) return null;
  const parts = p.slice(0, n);
  return same(p[n], hmac(purpose, parts.join("."))) ? parts : null;
}

/** After the password: remember for 5 minutes who still has to type a code. */
export async function startChallenge(adminId: string) {
  const exp = String(Date.now() + CHALLENGE_MS);
  (await cookies()).set(CHALLENGE, signed("2fa-challenge", [adminId, exp]), { httpOnly: true, sameSite: "lax", secure: secure(), path: "/", maxAge: CHALLENGE_MS / 1000 });
}

export async function challengeAdminId(): Promise<string | null> {
  const p = opened("2fa-challenge", (await cookies()).get(CHALLENGE)?.value, 2);
  return p && Number(p[1]) > Date.now() ? p[0] : null;
}

export async function endChallenge() {
  (await cookies()).delete(CHALLENGE);
}

export async function rememberDevice(a: { id: string; totpSecret: string | null }) {
  const exp = String(Date.now() + REMEMBER_MS);
  (await cookies()).set(REMEMBER, signed("2fa-remember", [a.id, exp, secretTag(a.totpSecret)]), { httpOnly: true, sameSite: "lax", secure: secure(), path: "/", maxAge: REMEMBER_MS / 1000 });
}

/** A "remember this device" cookie for this person and their current 2FA secret. */
export async function deviceRemembered(a: { id: string; totpSecret: string | null }): Promise<boolean> {
  const p = opened("2fa-remember", (await cookies()).get(REMEMBER)?.value, 3);
  return !!p && p[0] === a.id && Number(p[1]) > Date.now() && p[2] === secretTag(a.totpSecret);
}

/**
 * Checks an authenticator code against the person's secret and uses it up:
 * the step is stored atomically, so the same code (or an older one) cannot be replayed.
 */
export async function consumeTotp(a: { id: string; totpSecret: string | null }, code: string, box = a.totpSecret): Promise<boolean> {
  const secret = box ? decrypt("totp", box) : null;
  if (!secret) return false;
  const step = matchTotp(secret, code);
  if (step === null) return false;
  const r = await db.admin.updateMany({ where: { id: a.id, totpLastStep: { lt: step } }, data: { totpLastStep: step } });
  return r.count === 1;
}

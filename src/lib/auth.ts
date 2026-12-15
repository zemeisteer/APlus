import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import type { Locale } from "./i18n";
import { clientIp } from "./rate-limit";

type Kind = "STUDENT" | "ADMIN";
const COOKIE: Record<Kind, string> = { STUDENT: "aplus_s", ADMIN: "aplus_a" };
const TTL_MS: Record<Kind, number> = { STUDENT: 30 * 864e5, ADMIN: 12 * 3600e3 };

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

/** Readable temporary password, e.g. "k7m-p4x-9qd". */
export function tempPassword(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const b = randomBytes(9);
  let s = "";
  for (let i = 0; i < 9; i++) s += abc[b[i] % abc.length] + (i === 2 || i === 5 ? "-" : "");
  return s;
}

async function setCookie(kind: Kind, token: string, expires: Date) {
  (await cookies()).set(COOKIE[kind], token, {
    httpOnly: true,
    sameSite: "lax",
    // Secure unless explicitly turned off for local plain-http development.
    secure: process.env.COOKIE_SECURE !== "false",
    path: "/",
    expires,
  });
}

export async function createSession(kind: Kind, userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TTL_MS[kind]);
  const ip = await clientIp();
  const userAgent = ((await headers()).get("user-agent") ?? "").slice(0, 300);
  await db.session.create({ data: { tokenHash: sha(token), kind, userId, expiresAt, ip, userAgent } });
  await setCookie(kind, token, expiresAt);
  return { ip, userAgent };
}

export async function destroySession(kind: Kind) {
  const jar = await cookies();
  const token = jar.get(COOKIE[kind])?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha(token) } });
  jar.delete(COOKIE[kind]);
}

/** End every session of a user (after a password reset). */
export async function destroyAllSessions(kind: Kind, userId: string) {
  await db.session.deleteMany({ where: { kind, userId } });
}

const SEEN_EVERY_MS = 5 * 60e3;

/** The signed-in session of this request, if valid. Notes activity at most every 5 minutes. */
export const currentSession = cache(async (kind: Kind) => {
  const token = (await cookies()).get(COOKIE[kind])?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha(token) } });
  if (!s || s.kind !== kind || s.expiresAt < new Date()) return null;
  if (Date.now() - s.lastSeenAt.getTime() > SEEN_EVERY_MS) await db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
  return s;
});

const sessionUserId = async (kind: Kind) => (await currentSession(kind))?.userId ?? null;

/**
 * Staff stay signed in while the panel is open: each heartbeat moves the end of the session 12 hours ahead.
 * Called from a route handler (only those may set cookies outside a form post). Returns false if signed out.
 */
export async function refreshAdminSession(): Promise<boolean> {
  const s = await currentSession("ADMIN");
  if (!s) return false;
  const token = (await cookies()).get(COOKIE.ADMIN)!.value;
  const expiresAt = new Date(Date.now() + TTL_MS.ADMIN);
  await db.session.update({ where: { id: s.id }, data: { expiresAt, lastSeenAt: new Date() } });
  await setCookie("ADMIN", token, expiresAt);
  return true;
}

/** Sessions of a user that are still valid, newest activity first. */
export async function listSessions(kind: Kind, userId: string) {
  return db.session.findMany({ where: { kind, userId, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } });
}

/** End every session of a user except the one making this request. */
export async function destroyOtherSessions(kind: Kind, userId: string) {
  const cur = await currentSession(kind);
  return (await db.session.deleteMany({ where: { kind, userId, ...(cur ? { id: { not: cur.id } } : {}) } })).count;
}

export const getStudent = cache(async () => {
  const id = await sessionUserId("STUDENT");
  return id ? db.student.findFirst({ where: { id, deletedAt: null } }) : null;
});

export const getAdmin = cache(async () => {
  const id = await sessionUserId("ADMIN");
  if (!id) return null;
  const a = await db.admin.findUnique({ where: { id } });
  return a?.active ? a : null;
});

export async function requireStudent(locale: Locale) {
  const s = await getStudent();
  if (!s) redirect(`/${locale}/login`);
  return s;
}

export async function requireAdmin(locale: Locale) {
  const a = await getAdmin();
  if (!a) redirect(`/${locale}/admin/login`);
  return a;
}


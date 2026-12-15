import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import type { Locale } from "./i18n";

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

export async function createSession(kind: Kind, userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TTL_MS[kind]);
  await db.session.create({ data: { tokenHash: sha(token), kind, userId, expiresAt } });
  const jar = await cookies();
  jar.set(COOKIE[kind], token, {
    httpOnly: true,
    sameSite: "lax",
    // Secure unless explicitly turned off for local plain-http development.
    secure: process.env.COOKIE_SECURE !== "false",
    path: "/",
    expires: expiresAt,
  });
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

const sessionUserId = cache(async (kind: Kind): Promise<string | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE[kind])?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha(token) } });
  if (!s || s.kind !== kind || s.expiresAt < new Date()) return null;
  return s.userId;
});

export const getStudent = cache(async () => {
  const id = await sessionUserId("STUDENT");
  return id ? db.student.findUnique({ where: { id } }) : null;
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

/* Simple in-memory login throttle: 8 failures per key per 15 minutes. Per server process. */
const FAILS = new Map<string, { n: number; until: number }>();
const WINDOW = 15 * 60e3;
export function throttled(key: string): boolean {
  const f = FAILS.get(key);
  return !!f && f.until > Date.now() && f.n >= 8;
}
export function noteFailure(key: string) {
  const f = FAILS.get(key);
  if (!f || f.until < Date.now()) FAILS.set(key, { n: 1, until: Date.now() + WINDOW });
  else f.n++;
}
export function clearFailures(key: string) {
  FAILS.delete(key);
}

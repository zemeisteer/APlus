import "server-only";
import { randomInt, timingSafeEqual } from "node:crypto";
import { hmac } from "./secrets";
import { db } from "./db";
import { sendMail } from "./mailer";
import { getT, type Locale } from "./i18n";
import type { CodePurpose } from "@/generated/prisma/client";

const TTL_MS = 3 * 60_000;
const MAX_TRIES = 5;
const RESEND_MS = 60_000;
const PER_HOUR = 5;

export const normEmail = (s: string) => s.trim().toLowerCase().slice(0, 200);
export const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
// Keyed with the server secret: a stolen table cannot be brute-forced (a 6-digit code has only a million values).
const hash = (email: string, code: string) => hmac("email-code", `${email}:${code}`);

export type IssueResult = "sent" | "wait" | "limit" | "fail";

/** Creates and emails a 6-digit code. Older unused codes for the same email and purpose stop working. */
export async function issueCode(purpose: CodePurpose, email: string, userKind: "student" | "staff", userId: string, locale: Locale): Promise<IssueResult> {
  const recent = await db.emailCode.findMany({ where: { email, createdAt: { gt: new Date(Date.now() - 3600_000) } }, orderBy: { createdAt: "desc" } });
  const last = recent.find((c) => c.purpose === purpose);
  if (last && Date.now() - last.createdAt.getTime() < RESEND_MS) return "wait";
  if (recent.length >= PER_HOUR) return "limit";
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.emailCode.updateMany({ where: { email, purpose, usedAt: null }, data: { usedAt: new Date() } });
  await db.emailCode.create({ data: { purpose, email, userKind, userId, codeHash: hash(email, code), expiresAt: new Date(Date.now() + TTL_MS) } });
  const t = getT(locale);
  const subject = purpose === "VERIFY_EMAIL" ? t("mail_verify_subj") : t("mail_reset_subj");
  const text = `${t(purpose === "VERIFY_EMAIL" ? "mail_verify_body" : "mail_reset_body")}\n\n${code}\n\n${t("mail_footer")}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#0F1B33">
<p>${t(purpose === "VERIFY_EMAIL" ? "mail_verify_body" : "mail_reset_body")}</p>
<p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:24px 0">${code}</p>
<p style="color:#56627A;font-size:13px">${t("mail_footer")}</p></div>`;
  return (await sendMail({ to: email, subject, text, html })) ? "sent" : "fail";
}

/** Checks a code. On success it is used up and the owner is returned. */
export async function checkCode(purpose: CodePurpose, email: string, code: string): Promise<{ userKind: string; userId: string } | null> {
  const c = await db.emailCode.findFirst({ where: { email, purpose, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  if (!c) return null;
  // Count the attempt before comparing, atomically: parallel requests cannot get more than MAX_TRIES guesses.
  const slot = await db.emailCode.updateMany({ where: { id: c.id, usedAt: null, attempts: { lt: MAX_TRIES } }, data: { attempts: { increment: 1 } } });
  if (!slot.count) return null;
  const given = Buffer.from(hash(email, code.replace(/\D/g, "").slice(0, 6)));
  const ok = given.length === c.codeHash.length && timingSafeEqual(given, Buffer.from(c.codeHash));
  if (!ok) return null;
  const r = await db.emailCode.updateMany({ where: { id: c.id, usedAt: null }, data: { usedAt: new Date() } });
  return r.count ? { userKind: c.userKind, userId: c.userId } : null;
}

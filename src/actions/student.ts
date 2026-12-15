"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { getT, isLocale, type Locale } from "@/lib/i18n";
import {
  createSession, destroyAllSessions, destroySession, getStudent, hashPassword,
  verifyPassword,
} from "@/lib/auth";
import { clientIp, overLimit, resetLimit, type LimitName } from "@/lib/rate-limit";

export type FormState = { error?: string; ok?: string };

const loc = (fd: FormData): Locale => {
  const l = String(fd.get("locale"));
  return isLocale(l) ? l : "uz";
};

export async function loginStudent(_p: FormState, fd: FormData): Promise<FormState> {
  const locale = loc(fd);
  const t = getT(locale);
  const phone = normalizePhone(String(fd.get("phone") || ""));
  const password = String(fd.get("password") || "");
  const ip = await clientIp();
  const keys: [LimitName, string][] = [["signinPair", `s:${phone}:${ip}`], ["signinAccount", `s:${phone}`]];
  if (await overLimit(...keys, ["signinIp", ip])) return { error: t("err_too_many") };
  const s = phone ? await db.student.findUnique({ where: { phone } }) : null;
  if (!s || !(await verifyPassword(password, s.passwordHash))) return { error: t("err_login") };
  // Success forgets this account's count, never the IP's.
  await resetLimit(...keys);
  await db.student.update({ where: { id: s.id }, data: { lastLoginAt: new Date() } });
  await createSession("STUDENT", s.id);
  redirect(`/${locale}/cabinet${s.mustChangePassword ? "/password" : ""}`);
}

export async function registerStudent(_p: FormState, fd: FormData): Promise<FormState> {
  const locale = loc(fd);
  const t = getT(locale);
  const name = String(fd.get("name") || "").trim().slice(0, 120);
  const phone = normalizePhone(String(fd.get("phone") || ""));
  const pw = String(fd.get("password") || "");
  const pw2 = String(fd.get("password2") || "");
  if (name.length < 2) return { error: t("err_name") };
  if (!phone) return { error: t("err_phone") };
  if (pw.length < 6) return { error: t("err_pw_short") };
  if (pw !== pw2) return { error: t("err_pw_match") };
  if (await overLimit(["signup", await clientIp()])) return { error: t("err_too_many") };
  if (await db.student.findUnique({ where: { phone } })) return { error: t("err_phone_taken") };
  const s = await db.student.create({ data: { name, phone, passwordHash: await hashPassword(pw) } });
  await db.application.updateMany({ where: { phone, studentId: null }, data: { studentId: s.id } });
  await createSession("STUDENT", s.id);
  redirect(`/${locale}/cabinet`);
}

export async function logoutStudent(fd: FormData) {
  await destroySession("STUDENT");
  redirect(`/${loc(fd)}/login`);
}

export async function changePassword(_p: FormState, fd: FormData): Promise<FormState> {
  const locale = loc(fd);
  const t = getT(locale);
  const s = await getStudent();
  if (!s) redirect(`/${locale}/login`);
  const cur = String(fd.get("current") || "");
  const pw = String(fd.get("password") || "");
  const pw2 = String(fd.get("password2") || "");
  if (!(await verifyPassword(cur, s.passwordHash))) return { error: t("pw_wrong") };
  if (pw.length < 6) return { error: t("err_pw_short") };
  if (pw !== pw2) return { error: t("err_pw_match") };
  await db.student.update({ where: { id: s.id }, data: { passwordHash: await hashPassword(pw), mustChangePassword: false } });
  await destroyAllSessions("STUDENT", s.id);
  await createSession("STUDENT", s.id);
  redirect(`/${locale}/cabinet`);
}

export async function setTarget(fd: FormData) {
  const s = await getStudent();
  if (!s) return;
  const v = Math.round((Number(fd.get("target")) || 0) / 10) * 10;
  await db.student.update({ where: { id: s.id }, data: { targetScore: Math.max(400, Math.min(1600, v || 1400)) } });
  revalidatePath(`/${loc(fd)}/cabinet`);
}

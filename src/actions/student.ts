"use server";
import { dummyHash, needsRehash } from "@/lib/password";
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
  if (!s) {
    await verifyPassword(password, await dummyHash()); // same time whether or not the phone is registered
    return { error: t("err_login") };
  }
  if (!(await verifyPassword(password, s.passwordHash))) return { error: t("err_login") };
  // Success forgets this account's count, never the IP's.
  await resetLimit(...keys);
  // An old-format hash is replaced now that the password is known.
  const upgrade = needsRehash(s.passwordHash) ? { passwordHash: await hashPassword(password) } : {};
  await db.student.update({ where: { id: s.id }, data: { lastLoginAt: new Date(), ...upgrade } });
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

/**
 * The student deletes their own account after typing their phone and password again.
 * Personal data and study history are erased; payments and applications stay as the centre's records,
 * attached to an empty, anonymous row (no name, phone, email or password that could sign in).
 */
export async function deleteMyAccount(_p: FormState, fd: FormData): Promise<FormState> {
  const locale = loc(fd);
  const t = getT(locale);
  const s = await getStudent();
  if (!s) redirect(`/${locale}/login`);
  const ip = await clientIp();
  if (await overLimit(["signinPair", `del:${s.id}:${ip}`], ["signinIp", ip])) return { error: t("err_too_many") };
  const phone = normalizePhone(String(fd.get("phone") || ""));
  if (phone !== s.phone || !(await verifyPassword(String(fd.get("password") || ""), s.passwordHash))) return { error: t("del_wrong") };
  if (fd.get("sure") !== "on") return { error: t("del_tick") };
  const anon = `deleted-${s.id}`;
  await db.$transaction([
    db.attempt.deleteMany({ where: { studentId: s.id } }),
    db.practiceAnswer.deleteMany({ where: { studentId: s.id } }),
    db.activityDay.deleteMany({ where: { studentId: s.id } }),
    db.studentGroup.deleteMany({ where: { studentId: s.id } }),
    db.application.updateMany({ where: { studentId: s.id }, data: { studentId: null } }),
    db.emailCode.deleteMany({ where: { userKind: "student", userId: s.id } }),
    db.session.deleteMany({ where: { kind: "STUDENT", userId: s.id } }),
    db.student.update({
      where: { id: s.id },
      data: {
        name: t("del_name"), phone: anon, email: null, emailVerifiedAt: null, passwordHash: "!", parentPhone: "", school: "",
        grade: "", placementScore: null, notes: "", mustChangePassword: false, deletedAt: new Date(),
      },
    }),
  ]);
  await destroySession("STUDENT");
  redirect(`/${locale}/login?deleted=1`);
}

export async function setTarget(fd: FormData) {
  const s = await getStudent();
  if (!s) return;
  const v = Math.round((Number(fd.get("target")) || 0) / 10) * 10;
  await db.student.update({ where: { id: s.id }, data: { targetScore: Math.max(400, Math.min(1600, v || 1400)) } });
  revalidatePath(`/${loc(fd)}/cabinet`);
}

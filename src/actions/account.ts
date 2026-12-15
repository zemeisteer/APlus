"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getT, isLocale, type Locale } from "@/lib/i18n";
import { createSession, destroyAllSessions, getStudent, hashPassword } from "@/lib/auth";
import { checkCode, issueCode, normEmail, validEmail, type IssueResult } from "@/lib/email-codes";
import { audit } from "@/lib/staff";
import { clientIp, overLimit } from "@/lib/rate-limit";

export type CodeState = { error?: string; sent?: string; done?: boolean };

const loc = (fd: FormData): Locale => {
  const l = String(fd.get("locale"));
  return isLocale(l) ? l : "uz";
};
const issueError = (r: IssueResult, t: ReturnType<typeof getT>) => (r === "wait" ? t("code_wait") : r === "limit" ? t("code_limit") : r === "fail" ? t("code_fail") : undefined);

/** Student adds or changes their email: a code is sent to it first. */
export async function sendVerifyCode(_p: CodeState, fd: FormData): Promise<CodeState> {
  const locale = loc(fd);
  const t = getT(locale);
  const s = await getStudent();
  if (!s) redirect(`/${locale}/login`);
  const email = normEmail(String(fd.get("email") || ""));
  if (!validEmail(email)) return { error: t("err_email") };
  const other = await db.student.findUnique({ where: { email } });
  if (other && other.id !== s.id) return { error: t("err_email_taken") };
  if (await overLimit(["codeSendIp", await clientIp()])) return { error: t("err_too_many") };
  const r = await issueCode("VERIFY_EMAIL", email, "student", s.id, locale);
  return r === "sent" ? { sent: email } : { error: issueError(r, t), sent: r === "wait" ? email : undefined };
}

export async function confirmEmail(_p: CodeState, fd: FormData): Promise<CodeState> {
  const locale = loc(fd);
  const t = getT(locale);
  const s = await getStudent();
  if (!s) redirect(`/${locale}/login`);
  const email = normEmail(String(fd.get("email") || ""));
  if (await overLimit(["codeVerify", await clientIp()])) return { error: t("err_too_many"), sent: email };
  const who = await checkCode("VERIFY_EMAIL", email, String(fd.get("code") || ""));
  if (!who || who.userKind !== "student" || who.userId !== s.id) return { error: t("code_bad"), sent: email };
  const other = await db.student.findUnique({ where: { email } });
  if (other && other.id !== s.id) return { error: t("err_email_taken") };
  await db.student.update({ where: { id: s.id }, data: { email, emailVerifiedAt: new Date() } });
  revalidatePath(`/${locale}/cabinet`, "layout");
  return { done: true };
}

/** Step 1 of password recovery. The answer is the same whether or not the email is known. */
export async function sendResetCode(_p: CodeState, fd: FormData): Promise<CodeState> {
  const locale = loc(fd);
  const t = getT(locale);
  const email = normEmail(String(fd.get("email") || ""));
  const kind = fd.get("kind") === "staff" ? "staff" : "student";
  if (!validEmail(email)) return { error: t("err_email") };
  if (await overLimit(["codeSendIp", await clientIp()])) return { error: t("err_too_many") };
  let r: IssueResult = "sent";
  if (kind === "student") {
    const s = await db.student.findUnique({ where: { email } });
    if (s?.emailVerifiedAt) r = await issueCode("RESET_PASSWORD", email, "student", s.id, locale);
  } else {
    const a = await db.admin.findUnique({ where: { email } });
    if (a?.active) r = await issueCode("RESET_PASSWORD", email, "staff", a.id, locale);
  }
  if (r === "wait" || r === "limit" || r === "fail") return { error: issueError(r, t), sent: r === "wait" ? email : undefined };
  return { sent: email };
}

/** Step 2: the code and a new password. Signs the person in. */
export async function resetWithCode(_p: CodeState, fd: FormData): Promise<CodeState> {
  const locale = loc(fd);
  const t = getT(locale);
  const email = normEmail(String(fd.get("email") || ""));
  const kind = fd.get("kind") === "staff" ? "staff" : "student";
  const pw = String(fd.get("password") || "");
  const min = kind === "staff" ? 10 : 6;
  if (pw.length < min) return { error: kind === "staff" ? t("acc_min") : t("err_pw_short"), sent: email };
  if (pw !== String(fd.get("password2") || "")) return { error: t("err_pw_match"), sent: email };
  if (await overLimit(["codeVerify", await clientIp()])) return { error: t("err_too_many"), sent: email };
  const who = await checkCode("RESET_PASSWORD", email, String(fd.get("code") || ""));
  if (!who || who.userKind !== kind) return { error: t("code_bad"), sent: email };
  const passwordHash = await hashPassword(pw);
  if (kind === "student") {
    await db.student.update({ where: { id: who.userId }, data: { passwordHash, mustChangePassword: false } });
    await destroyAllSessions("STUDENT", who.userId);
    await createSession("STUDENT", who.userId);
    redirect(`/${locale}/cabinet`);
  }
  const a = await db.admin.update({ where: { id: who.userId }, data: { passwordHash, mustChangePassword: false } });
  await destroyAllSessions("ADMIN", a.id);
  await audit(a, "staff.password_reset_by_email");
  // An email code never replaces the authenticator: with 2FA on, sign in with the new password and a code.
  if (a.totpEnabledAt) redirect(`/${locale}/admin/login?reset=1`);
  await createSession("ADMIN", a.id);
  redirect(`/${locale}/admin${a.role === "ADMIN" ? "" : "/activity"}`);
}

"use server";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { destroyAllSessions, destroyOtherSessions, getAdmin, verifyPassword } from "@/lib/auth";
import { getT, isLocale, type Locale } from "@/lib/i18n";
import { audit, can } from "@/lib/staff";
import { encrypt, decrypt } from "@/lib/crypto";
import { newTotpSecret, otpauthUri } from "@/lib/totp";
import { challengeAdminId, endChallenge, rememberDevice, consumeTotp } from "@/lib/two-factor";
import { finishStaffLogin } from "@/lib/staff-login";
import { overLimit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import type { FormState } from "./admin";

const loc = (fd: FormData): Locale => {
  const l = String(fd.get("locale"));
  return isLocale(l) ? l : "uz";
};
const refresh = (locale: string) => revalidatePath(`/${locale}/admin`, "layout");

/** Sign-in step 2: the code from the authenticator app. */
export async function verifyStaffCode(_p: FormState, fd: FormData): Promise<FormState> {
  const locale = loc(fd);
  const t = getT(locale);
  const id = await challengeAdminId();
  if (!id) return { error: t("tf_expired") };
  if (await overLimit(["codeVerify", `2fa:${id}`])) return { error: t("err_too_many"), twofa: true };
  const a = await db.admin.findUnique({ where: { id } });
  if (!a || !a.active || !a.totpEnabledAt) return { error: t("tf_expired") };
  if (!(await consumeTotp(a, String(fd.get("code") || "")))) return { error: t("tf_bad"), twofa: true };
  await endChallenge();
  if (fd.get("remember") === "on") await rememberDevice(a);
  return finishStaffLogin(a, locale, "login.2fa");
}

export type TotpSetup = { error?: string; secret?: string; qr?: string };

/** Starts turning 2FA on: a new secret, shown once as a QR code and as text. */
export async function startTotpSetup(locale: string): Promise<TotpSetup> {
  const a = await getAdmin();
  if (!a) return { error: "Forbidden" };
  if (a.totpEnabledAt) return { error: getT(isLocale(locale) ? locale : "uz")("tf_already") };
  const secret = newTotpSecret();
  await db.admin.update({ where: { id: a.id }, data: { totpPending: encrypt("totp", secret) } });
  const uri = otpauthUri(secret, a.email, (await getSettings()).name || "A+ Academy");
  return { secret: secret.replace(/(.{4})/g, "$1 ").trim(), qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }) };
}

/** Finishes turning 2FA on once the app shows a matching code. Other devices are signed out. */
export async function confirmTotpSetup(_p: FormState, fd: FormData): Promise<FormState> {
  const locale = loc(fd);
  const t = getT(locale);
  const a = await getAdmin();
  if (!a?.totpPending) return { error: t("tf_expired") };
  if (await overLimit(["codeVerify", `2fa:${a.id}`])) return { error: t("err_too_many") };
  if (!decrypt("totp", a.totpPending) || !(await consumeTotp(a, String(fd.get("code") || ""), a.totpPending))) return { error: t("tf_bad") };
  await db.admin.update({ where: { id: a.id }, data: { totpSecret: a.totpPending, totpPending: null, totpEnabledAt: new Date() } });
  await destroyOtherSessions("ADMIN", a.id);
  await audit(a, "2fa.on");
  refresh(locale);
  return { ok: t("tf_on_done") };
}

/** Turns 2FA off: needs the password and a current code. */
export async function disableTotp(_p: FormState, fd: FormData): Promise<FormState> {
  const locale = loc(fd);
  const t = getT(locale);
  const a = await getAdmin();
  if (!a?.totpEnabledAt) return { error: "Forbidden" };
  if (await overLimit(["codeVerify", `2fa:${a.id}`])) return { error: t("err_too_many") };
  if (!(await verifyPassword(String(fd.get("current") || ""), a.passwordHash))) return { error: t("pw_wrong") };
  if (!(await consumeTotp(a, String(fd.get("code") || "")))) return { error: t("tf_bad") };
  await db.admin.update({ where: { id: a.id }, data: { totpSecret: null, totpPending: null, totpEnabledAt: null } });
  await audit(a, "2fa.off");
  refresh(locale);
  return { ok: t("tf_off_done") };
}

/** Lost phone: an admin clears another staff member's 2FA and signs them out everywhere. */
export async function resetStaffTotp(id: string, locale: string) {
  const a = await getAdmin();
  if (!a || !can(a, "staff") || id === a.id) throw new Error("Forbidden");
  const target = await db.admin.update({ where: { id }, data: { totpSecret: null, totpPending: null, totpEnabledAt: null }, select: { email: true } });
  await destroyAllSessions("ADMIN", id);
  await audit(a, "staff.2fa_reset", target.email);
  refresh(locale);
}

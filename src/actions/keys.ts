"use server";
import { revalidatePath } from "next/cache";
import { getAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getT, isLocale, type Locale } from "@/lib/i18n";
import { audit, isAdminRole } from "@/lib/staff";
import { consumeTotp } from "@/lib/two-factor";
import { overLimit } from "@/lib/rate-limit";
import { cleanKey, isKeyName, loadKeys, maskKey, sealKey } from "@/lib/keys";

export type KeyState = { ok?: string; error?: string; shown?: string };

/**
 * Sets or clears one integration key. Administrators only, with two-factor sign-in switched on, and every
 * change needs a fresh authenticator code (a stolen session cookie alone cannot change payment keys).
 * The value is stored encrypted and is never sent back; the audit log records the key name, not the value.
 */
export async function changeKey(_p: KeyState, fd: FormData): Promise<KeyState> {
  const raw = String(fd.get("locale") ?? "");
  const locale: Locale = isLocale(raw) ? raw : "uz";
  const t = getT(locale);
  const a = await getAdmin();
  if (!a || !isAdminRole(a)) throw new Error("Forbidden");
  if (!a.totpEnabledAt || !a.totpSecret) return { error: t("key_need_2fa") };
  const name = fd.get("name");
  if (!isKeyName(name)) return { error: t("err_generic") };
  if (await overLimit(["keys", a.id])) return { error: t("err_too_many") };
  const code = String(fd.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code) || !(await consumeTotp(a, code))) return { error: t("key_bad_code") };
  const clear = fd.get("op") === "clear";
  if (clear) {
    await db.integrationKey.deleteMany({ where: { name } });
    await audit(a, "integration_key.clear", name);
  } else {
    const value = cleanKey(name, String(fd.get("value") ?? ""));
    if (value === null) return { error: t("key_bad_value") };
    const row = { value: sealKey(name, value), last4: value.slice(-4), updatedBy: a.email };
    await db.integrationKey.upsert({ where: { name }, create: { name, ...row }, update: row });
    await audit(a, "integration_key.set", name);
  }
  await loadKeys(true);
  revalidatePath(`/${locale}/admin`, "layout");
  revalidatePath(`/${locale}`, "layout");
  return clear ? { ok: t("key_cleared") } : { ok: t("key_saved"), shown: maskKey(name, String(fd.get("value") ?? "").trim()) };
}

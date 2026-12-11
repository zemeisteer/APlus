"use client";
import Link from "next/link";
import { useActionState } from "react";
import { noReset } from "@/components/noReset";
import { getT, type Locale } from "@/lib/i18n";
import { loginAdmin, type FormState } from "@/actions/admin";

export function AdminLoginForm({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<FormState, FormData>(loginAdmin, {});
  return (
    <form className="panel" onSubmit={noReset(action)} style={{ maxWidth: 420, margin: "26px 0 70px" }} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        <div className="field full">
          <label htmlFor="ad-email">{t("f_email")}</label>
          <input id="ad-email" name="email" type="email" autoComplete="username" required />
        </div>
        <div className="field full">
          <label htmlFor="ad-pw">{t("f_password")}</label>
          <input id="ad-pw" name="password" type="password" autoComplete="current-password" required />
        </div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full"><button className="btn" type="submit" disabled={pending}>{t("login_btn")}</button></div>
        <p className="full" style={{ fontSize: 14, margin: 0 }}><Link href={`/${locale}/forgot?kind=staff`}>{t("fg_link")}</Link></p>
      </div>
    </form>
  );
}

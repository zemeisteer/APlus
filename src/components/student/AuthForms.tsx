"use client";
import { PhoneInput } from "@/components/PhoneInput";
import { useActionState } from "react";
import Link from "next/link";
import { noReset } from "@/components/noReset";
import { getT, type Locale } from "@/lib/i18n";
import { changePassword, deleteMyAccount, loginStudent, registerStudent, type FormState } from "@/actions/student";

export function LoginForm({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<FormState, FormData>(loginStudent, {});
  return (
    <form method="post" className="panel" onSubmit={noReset(action)} noValidate>
      <h3>{t("login_h")}</h3>
      <p className="muted" style={{ margin: "-6px 0 16px", fontSize: 14 }}>{t("login_lead")}</p>
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        <div className="field full">
          <label htmlFor="l-phone">{t("f_phone")}</label>
          <PhoneInput id="l-phone" name="phone" autoComplete="tel" required />
        </div>
        <div className="field full">
          <label htmlFor="l-pw">{t("f_password")}</label>
          <input id="l-pw" name="password" type="password" autoComplete="current-password" required />
        </div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full row">
          <button className="btn" type="submit" disabled={pending}>{t("login_btn")}</button>
        </div>
        <p className="full" style={{ fontSize: 14, margin: 0 }}><Link href={`/${locale}/forgot`}>{t("fg_link")}</Link></p>
      </div>
    </form>
  );
}

export function RegisterForm({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<FormState, FormData>(registerStudent, {});
  return (
    <form method="post" className="panel" onSubmit={noReset(action)} noValidate>
      <h3>{t("reg_h")}</h3>
      <p className="muted" style={{ margin: "-6px 0 16px", fontSize: 14 }}>{t("reg_lead")}</p>
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        <div className="field full">
          <label htmlFor="r-name">{t("f_name")}</label>
          <input id="r-name" name="name" type="text" autoComplete="name" required />
        </div>
        <div className="field full">
          <label htmlFor="r-phone">{t("f_phone")}</label>
          <PhoneInput id="r-phone" name="phone" autoComplete="tel" required />
        </div>
        <div className="field">
          <label htmlFor="r-pw">{t("f_password")}</label>
          <input id="r-pw" name="password" type="password" autoComplete="new-password" minLength={6} required />
          <span className="muted" style={{ fontSize: 12 }}>{t("pw_hint")}</span>
        </div>
        <div className="field">
          <label htmlFor="r-pw2">{t("f_password2")}</label>
          <input id="r-pw2" name="password2" type="password" autoComplete="new-password" required />
        </div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full">
          <button className="btn accent" type="submit" disabled={pending}>{t("reg_btn")}</button>
        </div>
      </div>
    </form>
  );
}

export function PasswordForm({ locale, must }: { locale: Locale; must: boolean }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, {});
  return (
    <form method="post" className="panel" onSubmit={noReset(action)} noValidate style={{ maxWidth: 520 }}>
      {must && <div className="note">{t("pw_must")}</div>}
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        <div className="field full">
          <label htmlFor="p-cur">{t("pw_current")}</label>
          <input id="p-cur" name="current" type="password" autoComplete="current-password" required />
        </div>
        <div className="field">
          <label htmlFor="p-new">{t("pw_new")}</label>
          <input id="p-new" name="password" type="password" autoComplete="new-password" minLength={6} required />
          <span className="muted" style={{ fontSize: 12 }}>{t("pw_hint")}</span>
        </div>
        <div className="field">
          <label htmlFor="p-new2">{t("f_password2")}</label>
          <input id="p-new2" name="password2" type="password" autoComplete="new-password" required />
        </div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full"><button className="btn" type="submit" disabled={pending}>{t("save")}</button></div>
      </div>
    </form>
  );
}

/** Deleting the account needs the phone and password typed again and a tick. */
export function DeleteAccountForm({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<FormState, FormData>(deleteMyAccount, {});
  return (
    <form method="post" onSubmit={noReset(action)} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <p className="muted" style={{ marginTop: 0 }}>{t("del_lead")}</p>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="d-phone">{t("f_phone")}</label>
          <PhoneInput id="d-phone" name="phone" autoComplete="tel" required />
        </div>
        <div className="field">
          <label htmlFor="d-pw">{t("f_password")}</label>
          <input id="d-pw" name="password" type="password" autoComplete="current-password" required />
        </div>
        <label className="full" style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14 }}>
          <input type="checkbox" name="sure" style={{ marginTop: 3 }} /> {t("del_sure")}
        </label>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full"><button className="btn danger" type="submit" disabled={pending}>{t("del_btn")}</button></div>
      </div>
    </form>
  );
}

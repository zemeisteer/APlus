"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { noReset } from "@/components/noReset";
import { getT, type Locale } from "@/lib/i18n";
import { loginAdmin, type FormState } from "@/actions/admin";
import { verifyStaffCode } from "@/actions/two-factor";

/** Sign-in step 2 for staff with 2FA on. */
function CodeStep({ locale, onBack }: { locale: Locale; onBack: (error?: string) => void }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<FormState, FormData>(verifyStaffCode, {});
  // The step timed out or the account changed: start again from the password.
  useEffect(() => {
    if (state.error && !state.twofa) onBack(state.error);
  }, [state, onBack]);
  return (
    <form method="post" onSubmit={noReset(action)} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        <p className="full muted" style={{ margin: 0 }}>{t("tf_step")}</p>
        <div className="field full">
          <label htmlFor="ad-code">{t("tf_code")}</label>
          <input id="ad-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus required className="mono" />
        </div>
        <label className="full check small"><input type="checkbox" name="remember" /> {t("tf_remember")}</label>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full"><button className="btn accent wide" type="submit" disabled={pending}>{t("tf_confirm")}</button></div>
        <p className="full" style={{ margin: 0 }}>
          <button type="button" className="btn text sm" onClick={() => onBack()}>{t("tf_back")}</button>
        </p>
      </div>
    </form>
  );
}

export function AdminLoginForm({ locale, notice }: { locale: Locale; notice?: string }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<FormState, FormData>(loginAdmin, {});
  const [leftStep, setLeftStep] = useState<FormState | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  if (state.twofa && leftStep !== state) {
    return <CodeStep locale={locale} onBack={(err) => { setLeftStep(state); setStepError(err ?? null); }} />;
  }
  const submit = noReset(action);
  return (
    <form method="post" onSubmit={(e) => { setStepError(null); submit(e); }} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        {notice && <div className="note full">{notice}</div>}
        <div className="field full">
          <label htmlFor="ad-email">{t("f_email")}</label>
          <input id="ad-email" name="email" type="email" autoComplete="username" required />
        </div>
        <div className="field full">
          <label htmlFor="ad-pw">{t("f_password")}</label>
          <input id="ad-pw" name="password" type="password" autoComplete="current-password" required />
        </div>
        {(stepError ?? state.error) && <div className="err full" role="alert">{stepError ?? state.error}</div>}
        <div className="full"><button className="btn accent wide" type="submit" disabled={pending}>{t("login_btn")}</button></div>
        <p className="full" style={{ fontSize: 14, margin: 0 }}><Link href={`/${locale}/forgot?kind=staff`}>{t("fg_link")}</Link></p>
      </div>
    </form>
  );
}

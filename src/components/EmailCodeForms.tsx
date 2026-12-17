"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { noReset } from "@/components/noReset";
import { getT, type Locale } from "@/lib/i18n";
import { confirmEmail, resetWithCode, sendResetCode, sendVerifyCode, type CodeState } from "@/actions/account";

/** Password recovery by email code, for students or staff. */
export function ForgotForm({ locale, kind }: { locale: Locale; kind: "student" | "staff" }) {
  const t = getT(locale);
  const [s1, send, p1] = useActionState<CodeState, FormData>(sendResetCode, {});
  const [s2, reset, p2] = useActionState<CodeState, FormData>(resetWithCode, {});
  const [again, setAgain] = useState(0);
  const email = s2.sent || s1.sent;
  const step2 = !!email && again === 0;
  return (
    <div className="panel" style={{ maxWidth: 520 }}>
      <h3>{t("fg_h")}</h3>
      {!step2 ? (
        <form method="post" onSubmit={noReset(send)} noValidate key={`s${again}`}>
          <p className="muted" style={{ marginTop: -6, fontSize: 14 }}>{t(kind === "staff" ? "fg_lead_staff" : "fg_lead_student")}</p>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="kind" value={kind} />
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="fg-email">{t("f_email")}</label>
              <input id="fg-email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={email} />
            </div>
            {s1.error && <div className="err full" role="alert">{s1.error}</div>}
            <div className="full"><button className="btn" type="submit" disabled={p1}>{t("code_send_btn")}</button></div>
            {kind === "student" && <p className="muted full" style={{ fontSize: 13 }}>{t("fg_no_email")}</p>}
          </div>
        </form>
      ) : (
        <form method="post" onSubmit={noReset(reset)} noValidate>
          <div className="note ok" role="status">{t("code_sent_maybe", email)}</div>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="email" value={email} />
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="fg-code">{t("f_code")}</label>
              <input id="fg-code" name="code" className="codein" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required />
            </div>
            <div className="field">
              <label htmlFor="fg-pw">{t("pw_new")}</label>
              <input id="fg-pw" name="password" type="password" autoComplete="new-password" required />
              <span className="muted" style={{ fontSize: 12 }}>{kind === "staff" ? t("acc_min") : t("pw_hint")}</span>
            </div>
            <div className="field">
              <label htmlFor="fg-pw2">{t("f_password2")}</label>
              <input id="fg-pw2" name="password2" type="password" autoComplete="new-password" required />
            </div>
            {s2.error && <div className="err full" role="alert">{s2.error}</div>}
            <div className="full row">
              <button className="btn accent" type="submit" disabled={p2}>{t("fg_set")}</button>
              <button className="btn ghost" type="button" onClick={() => setAgain((n) => n + 1)}>{t("code_other_email")}</button>
            </div>
          </div>
        </form>
      )}
      <p style={{ marginTop: 16, fontSize: 14 }}>
        <Link href={kind === "staff" ? `/${locale}/admin/login` : `/${locale}/login`}>← {t("login_btn")}</Link>
      </p>
    </div>
  );
}

/** Student adds or changes their email, confirmed with a code. */
export function EmailForm({ locale, current }: { locale: Locale; current: string | null }) {
  const t = getT(locale);
  const [s1, send, p1] = useActionState<CodeState, FormData>(sendVerifyCode, {});
  const [s2, confirm, p2] = useActionState<CodeState, FormData>(confirmEmail, {});
  const [editing, setEditing] = useState(!current);
  const [round, setRound] = useState(0);
  const email = s2.sent || s1.sent;
  if (s2.done) return <div className="note ok" role="status">{t("em_done")}</div>;
  return (
    <div>
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>{t("em_lead")}</p>
      <p><b>{current ? t("em_current", current) : t("em_none")}</b></p>
      {!editing ? (
        <button className="btn ghost sm" type="button" onClick={() => setEditing(true)}>{t("em_change")}</button>
      ) : !email || round > 0 ? (
        <form method="post" className="row" onSubmit={(e) => { setRound(0); noReset(send)(e); }} noValidate style={{ flexWrap: "wrap" }}>
          <input type="hidden" name="locale" value={locale} />
          <input name="email" type="email" inputMode="email" autoComplete="email" placeholder="name@example.com" aria-label={t("f_email")} required style={{ flex: "1 1 220px" }} />
          <button className="btn sm" type="submit" disabled={p1}>{t("code_send_btn")}</button>
          {s1.error && <div className="err" role="alert" style={{ width: "100%" }}>{s1.error}</div>}
        </form>
      ) : (
        <form method="post" onSubmit={noReset(confirm)} noValidate>
          <div className="note ok" role="status">{t("code_sent", email)}</div>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="email" value={email} />
          <div className="row" style={{ flexWrap: "wrap" }}>
            <input name="code" className="codein" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" aria-label={t("f_code")} required />
            <button className="btn sm accent" type="submit" disabled={p2}>{t("em_confirm_btn")}</button>
            <button className="btn sm ghost" type="button" onClick={() => setRound((n) => n + 1)}>{t("code_other_email")}</button>
          </div>
          {s2.error && <div className="err" role="alert">{s2.error}</div>}
        </form>
      )}
    </div>
  );
}

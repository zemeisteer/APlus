"use client";
import { useActionState, useState, useTransition } from "react";
import { noReset } from "@/components/noReset";
import { getT, type Locale } from "@/lib/i18n";
import type { FormState } from "@/actions/admin";
import { confirmTotpSetup, disableTotp, startTotpSetup, type TotpSetup } from "@/actions/two-factor";

export function TwoFactorPanel({ locale, since }: { locale: Locale; since: string | null }) {
  const t = getT(locale);
  const [setup, setSetup] = useState<TotpSetup | null>(null);
  const [starting, start] = useTransition();
  const [on, onAction, onPending] = useActionState<FormState, FormData>(confirmTotpSetup, {});
  const [off, offAction, offPending] = useActionState<FormState, FormData>(disableTotp, {});

  if (since) {
    return (
      <>
        <p className="muted" style={{ marginTop: 0 }}>
          <span className="chip d-easy">{t("tf_on")}</span> {t("tf_since")}: {since}
        </p>
        {on.ok && <div className="note">{on.ok}</div>}
        <form method="post" onSubmit={noReset(offAction)} noValidate>
          <input type="hidden" name="locale" value={locale} />
          <p className="muted">{t("tf_off_lead")}</p>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="tf-pw">{t("pw_current")}</label>
              <input id="tf-pw" name="current" type="password" autoComplete="current-password" required />
            </div>
            <div className="field">
              <label htmlFor="tf-off-code">{t("tf_code")}</label>
              <input id="tf-off-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required className="mono" />
            </div>
            {off.error && <div className="err full" role="alert">{off.error}</div>}
            <div className="full"><button className="btn ghost danger" type="submit" disabled={offPending}>{t("tf_turn_off")}</button></div>
          </div>
        </form>
        <p className="muted" style={{ fontSize: 13.5, marginBottom: 0 }}>{t("tf_lost")}</p>
      </>
    );
  }

  if (!setup?.qr || on.ok) {
    return (
      <>
        {off.ok && <div className="note">{off.ok}</div>}
        <p className="muted" style={{ marginTop: 0 }}><span className="chip">{t("tf_off")}</span></p>
        {setup?.error && <div className="err" role="alert">{setup.error}</div>}
        <button className="btn" type="button" disabled={starting} onClick={() => start(async () => setSetup(await startTotpSetup(locale)))}>
          {t("tf_turn_on")}
        </button>
      </>
    );
  }

  return (
    <form method="post" onSubmit={noReset(onAction)} noValidate className="tf-setup">
      <input type="hidden" name="locale" value={locale} />
      <p style={{ marginTop: 0 }}>{t("tf_scan")}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={setup.qr} alt="QR" width={180} height={180} className="tf-qr" />
      <p className="muted" style={{ fontSize: 13.5 }}>
        {t("tf_key")}: <code className="mono tf-key">{setup.secret}</code>
      </p>
      <p>{t("tf_enter")}</p>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="tf-code">{t("tf_code")}</label>
          <input id="tf-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required className="mono" autoFocus />
        </div>
        {on.error && <div className="err full" role="alert">{on.error}</div>}
        <div className="full"><button className="btn accent" type="submit" disabled={onPending}>{t("tf_confirm")}</button></div>
      </div>
    </form>
  );
}

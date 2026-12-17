"use client";
import { PhoneInput } from "@/components/PhoneInput";
import Link from "next/link";
import { useActionState, useState } from "react";
import { noReset } from "@/components/noReset";
import { getT, type Locale } from "@/lib/i18n";
import { submitApplication, type ApplyState } from "@/actions/public";

export function ApplyForm({ locale, courses, preset, stamp }: { locale: Locale; courses: { id: string; name: string }[]; preset: string; stamp: string }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<ApplyState, FormData>(submitApplication, {});
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (state.ok && state.ok.ref !== dismissed) {
    return (
      <div className="panel ok-box">
        <h3>{t("ok_h")}</h3>
        <div>
          <div className="eyebrow">{t("ok_ref")}</div>
          <div className="ref">{state.ok.ref}</div>
        </div>
        <p className="muted">{t("ok_txt")}</p>
        <div className="row">
          <Link className="btn accent" href={`/${locale}/cabinet`}>{t("ok_btn")}</Link>
          <button className="btn ghost" onClick={() => setDismissed(state.ok!.ref)}>{t("ok_again")}</button>
        </div>
      </div>
    );
  }
  const e = state.ok ? {} : state.errors ?? {};
  return (
    <form method="post" className="panel" onSubmit={noReset(action)} noValidate key={dismissed ?? ""}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="ft" value={stamp} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: -9999 }} />
      <div className="form-grid">
        <div className={`field full${e.name ? " bad" : ""}`}>
          <label htmlFor="a-name">{t("f_name")}</label>
          <input id="a-name" name="name" type="text" autoComplete="name" required />
          <div className="err">{e.name}</div>
        </div>
        <div className={`field${e.phone ? " bad" : ""}`}>
          <label htmlFor="a-phone">{t("f_phone")}</label>
          <PhoneInput id="a-phone" name="phone" autoComplete="tel" required />
          <div className="err">{e.phone}</div>
        </div>
        <div className="field">
          <label htmlFor="a-grade">{t("f_grade")}</label>
          <select id="a-grade" name="grade">
            {(["g9", "g10", "g11", "g_grad", "g_other"] as const).map((g) => <option key={g} value={g}>{t(g)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="a-course">{t("f_course")}</label>
          <select id="a-course" name="course" defaultValue={preset}>
            <option value="">{t("c_unsure")}</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="a-time">{t("f_time")}</label>
          <select id="a-time" name="time">
            {(["time_m", "time_a", "time_e"] as const).map((k) => <option key={k} value={k}>{t(k)}</option>)}
          </select>
        </div>
        <div className="field full">
          <label htmlFor="a-note">{t("f_note")}</label>
          <textarea id="a-note" name="note" maxLength={1000} />
        </div>
        {e.form && <div className="err full">{e.form}</div>}
        <p className="full muted" style={{ fontSize: 13, margin: 0 }}>{t("ap_privacy")} <Link href={`/${locale}/privacy`}>{t("ft_privacy")}</Link></p>
        <div className="full">
          <button className="btn accent" type="submit" disabled={pending}>{t("submit_app")}</button>
        </div>
      </div>
    </form>
  );
}

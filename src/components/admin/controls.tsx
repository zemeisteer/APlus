"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { noReset } from "@/components/noReset";
import { getT, type Locale } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/dict";
import {
  addStudent, applicationToStudent, changeStaffPassword, createStaff, resetStaffPassword, resetStudentPassword,
  setApplicationStatus, type FormState, type PwResult,
} from "@/actions/admin";

/** Two-step button: first click arms ("Sure?"), second click runs the action. */
export function ArmButton({ action, label, locale, cls = "btn sm text" }: { action: () => Promise<unknown>; label: string; locale: Locale; cls?: string }) {
  const t = getT(locale);
  const [armed, setArmed] = useState(false);
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (
    <button
      type="button"
      className={`${cls}${armed ? " danger" : ""}`}
      disabled={pending}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setArmed(false), 3000);
          return;
        }
        start(async () => { await action(); setArmed(false); });
      }}
    >
      {armed ? t("sure") : label}
    </button>
  );
}

export function StatusSelect({ id, status, locale }: { id: string; status: string; locale: Locale }) {
  const t = getT(locale);
  const [pending, start] = useTransition();
  return (
    <select
      className="sel-s"
      defaultValue={status}
      disabled={pending}
      aria-label={t("col_status")}
      onChange={(e) => { const v = e.target.value; start(() => setApplicationStatus(id, v, locale)); }}
    >
      {(["NEW", "CONTACTED", "ENROLLED", "DECLINED"] as const).map((s) => (
        <option key={s} value={s}>{t(`st_${s}`)}</option>
      ))}
    </select>
  );
}

export function Toggle({ checked, action, label }: { checked: boolean; action: (v: boolean) => Promise<unknown>; label: string }) {
  const [pending, start] = useTransition();
  return <input type="checkbox" defaultChecked={checked} disabled={pending} aria-label={label} onChange={(e) => { const v = e.target.checked; start(async () => { await action(v); }); }} />;
}

function PasswordModal({ pw, locale, studentId, onClose, staff }: { pw: string; locale: Locale; studentId?: string; onClose: () => void; staff?: boolean }) {
  const t = getT(locale);
  return (
    <div className="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="pw-h">
        <h3 id="pw-h">{t("temp_pw_h")}</h3>
        <div className="pwbox">{pw}</div>
        <p className="muted" style={{ marginTop: 14 }}>{t("temp_pw_txt")}</p>
        <div className="row end">
          {studentId && !staff && <Link className="btn ghost" href={`/${locale}/admin/students/${studentId}`}>{t("open")}</Link>}
          <button className="btn" onClick={onClose} autoFocus>{t("close")}</button>
        </div>
      </div>
    </div>
  );
}

function PwAction({ run, label, locale, cls, staff }: { run: () => Promise<PwResult>; label: string; locale: Locale; cls: string; staff?: boolean }) {
  const [res, setRes] = useState<PwResult | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <button
        type="button"
        className={cls}
        disabled={pending}
        onClick={() => start(async () => { const r = await run(); if (r.password) setRes(r); else router.refresh(); })}
      >
        {label}
      </button>
      {res?.password && <PasswordModal pw={res.password} locale={locale} studentId={res.studentId} staff={staff} onClose={() => { setRes(null); router.refresh(); }} />}
    </>
  );
}

export function MakeStudentButton({ id, locale }: { id: string; locale: Locale }) {
  return <PwAction run={() => applicationToStudent(id, locale)} label={getT(locale)("to_student")} locale={locale} cls="btn sm ghost" />;
}

export function ResetPasswordButton({ id, locale }: { id: string; locale: Locale }) {
  return <PwAction run={() => resetStudentPassword(id, locale)} label={getT(locale)("reset_pw")} locale={locale} cls="btn sm ghost" />;
}

export function AddStudentForm({ locale, groups = [] }: { locale: Locale; groups?: { id: string; name: string }[] }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<PwResult, FormData>(addStudent, {});
  const [closed, setClosed] = useState<string | null>(null);
  return (
    <>
      <form className="toolbar" onSubmit={noReset(action)} noValidate key={state.studentId ?? ""}>
        <input type="hidden" name="locale" value={locale} />
        <input type="text" name="name" placeholder={t("f_name")} aria-label={t("f_name")} required />
        <input type="tel" name="phone" placeholder="+998 __ ___ __ __" aria-label={t("f_phone")} required />
        {groups.length > 0 && (
          <select name="groupId" aria-label={t("ad_groups")} defaultValue="">
            <option value="">{t("grp_none")}</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        )}
        <button className="btn sm" type="submit" disabled={pending}>{t("add_student")}</button>
        {state.error && <span className="err">{state.error}</span>}
      </form>
      {state.password && closed !== state.password && (
        <PasswordModal pw={state.password} locale={locale} studentId={state.studentId} onClose={() => setClosed(state.password!)} />
      )}
    </>
  );
}

export function SavedNote({ show, locale, k = "saved" }: { show: boolean; locale: Locale; k?: DictKey }) {
  return show ? <div className="note ok">{getT(locale)(k)}</div> : null;
}

export function ResetStaffPasswordButton({ id, locale }: { id: string; locale: Locale }) {
  return <PwAction run={() => resetStaffPassword(id, locale)} label={getT(locale)("reset_pw")} locale={locale} cls="btn sm ghost" staff />;
}

export function AddStaffForm({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<PwResult, FormData>(createStaff, {});
  const [closed, setClosed] = useState<string | null>(null);
  return (
    <>
      <form className="toolbar" onSubmit={noReset(action)} noValidate key={state.studentId ?? ""}>
        <input type="hidden" name="locale" value={locale} />
        <input type="text" name="name" placeholder={t("f_name")} aria-label={t("f_name")} required />
        <input type="email" name="email" placeholder="name@example.com" aria-label={t("stf_email")} required />
        <select name="role" aria-label={t("stf_role")} defaultValue="TEACHER">
          <option value="TEACHER">{t("role_TEACHER")}</option>
          <option value="ADMIN">{t("role_ADMIN")}</option>
        </select>
        <button className="btn sm" type="submit" disabled={pending}>{t("stf_new")}</button>
        {state.error && <span className="err">{state.error}</span>}
      </form>
      {state.password && closed !== state.password && (
        <PasswordModal pw={state.password} locale={locale} staff onClose={() => setClosed(state.password!)} />
      )}
    </>
  );
}

export function StaffPasswordForm({ locale, must }: { locale: Locale; must: boolean }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<FormState, FormData>(changeStaffPassword, {});
  return (
    <form className="panel" onSubmit={noReset(action)} noValidate style={{ maxWidth: 520 }}>
      {must && <div className="note">{t("acc_must")}</div>}
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        <div className="field full">
          <label htmlFor="sp-cur">{t("pw_current")}</label>
          <input id="sp-cur" name="current" type="password" autoComplete="current-password" required />
        </div>
        <div className="field">
          <label htmlFor="sp-new">{t("pw_new")}</label>
          <input id="sp-new" name="password" type="password" autoComplete="new-password" minLength={10} required />
          <span className="muted" style={{ fontSize: 12 }}>{t("acc_min")}</span>
        </div>
        <div className="field">
          <label htmlFor="sp-new2">{t("f_password2")}</label>
          <input id="sp-new2" name="password2" type="password" autoComplete="new-password" required />
        </div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full"><button className="btn" type="submit" disabled={pending}>{t("save")}</button></div>
      </div>
    </form>
  );
}

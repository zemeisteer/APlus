"use client";
import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { noReset } from "@/components/noReset";
import { confirmDialog, toast } from "./feedback";
import { getT, type Locale } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/dict";
import {
  applicationToStudent, changeStaffPassword, resetStaffPassword, resetStudentPassword,
  setApplicationStatus, type FormState, type PwResult,
} from "@/actions/admin";

/**
 * A button that asks first (a confirmation dialog) and then runs the action, with a toast afterwards.
 * Used for deleting, disabling and other steps that are hard to undo.
 */
export function ArmButton({
  action, label, locale, cls = "btn sm text", confirm, done, danger = true,
}: { action: () => Promise<unknown>; label: string; locale: Locale; cls?: string; confirm?: string; done?: string; danger?: boolean }) {
  const t = getT(locale);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={cls}
      disabled={pending}
      onClick={async () => {
        if (!(await confirmDialog(confirm ?? t("confirm_del"), { yes: label, danger }))) return;
        start(async () => {
          try {
            await action();
            toast(done ?? t("toast_done"));
          } catch (e) {
            // A redirect from the action is not an error.
            if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
            toast(t("toast_err"), "err");
          }
        });
      }}
    >
      {label}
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
      onChange={(e) => {
        const v = e.target.value;
        start(async () => {
          await setApplicationStatus(id, v, locale);
          toast(`${t("col_status")}: ${t(`st_${v as "NEW"}`)}`);
        });
      }}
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

export function PasswordModal({ pw, locale, studentId, onClose, staff }: { pw: string; locale: Locale; studentId?: string; onClose: () => void; staff?: boolean }) {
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

export function SavedNote({ show, locale, k = "saved" }: { show: boolean; locale: Locale; k?: DictKey }) {
  return show ? <div className="note ok">{getT(locale)(k)}</div> : null;
}

export function ResetStaffPasswordButton({ id, locale }: { id: string; locale: Locale }) {
  return <PwAction run={() => resetStaffPassword(id, locale)} label={getT(locale)("reset_pw")} locale={locale} cls="btn sm ghost" staff />;
}

export function StaffPasswordForm({ locale, must }: { locale: Locale; must: boolean }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<FormState, FormData>(changeStaffPassword, {});
  return (
    <form onSubmit={noReset(action)} noValidate>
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
          <span className="hint">{t("acc_min")}</span>
        </div>
        <div className="field">
          <label htmlFor="sp-new2">{t("f_password2")}</label>
          <input id="sp-new2" name="password2" type="password" autoComplete="new-password" required />
        </div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        <div className="full"><button className="btn" type="submit" disabled={pending}>{t("acc_h")}</button></div>
      </div>
    </form>
  );
}

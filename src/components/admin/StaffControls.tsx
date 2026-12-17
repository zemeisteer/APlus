"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import { createStaff, setStaffRole, type PwResult } from "@/actions/admin";
import { noReset } from "@/components/noReset";
import { Modal } from "./ui";
import { PasswordModal } from "./controls";
import { toast } from "./feedback";

const ROLES = ["ADMIN", "MANAGER", "TEACHER"] as const;

/** "Add staff member" button with a form in a modal; shows the temporary password afterwards. */
export function AddStaffButton({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState<string | null>(null);
  const [login, setLogin] = useState<string | undefined>();
  const router = useRouter();
  return (
    <>
      <button type="button" className="btn sm" onClick={() => setOpen(true)}>+ {t("stf_new")}</button>
      {open && <AddStaffModal locale={locale} onClose={() => setOpen(false)} onDone={(p, l) => { setOpen(false); setPw(p); setLogin(l); }} />}
      {pw && <PasswordModal pw={pw} login={login} locale={locale} staff onClose={() => { setPw(null); router.refresh(); }} />}
    </>
  );
}

function AddStaffModal({ locale, onClose, onDone }: { locale: Locale; onClose: () => void; onDone: (pw: string, login?: string) => void }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<PwResult, FormData>(createStaff, {});
  useEffect(() => {
    if (state.password) onDone(state.password, state.login);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <Modal title={t("stf_new")} onClose={onClose} locale={locale}>
      <p className="muted" style={{ marginTop: 0 }}>{t("stf_new_lead")}</p>
      <form method="post" onSubmit={noReset(action)} noValidate className="staff-form">
        <input type="hidden" name="locale" value={locale} />
        <div className="form-grid">
          <div className="field full">
            <label htmlFor="st-name">{t("col_name")} *</label>
            <input id="st-name" name="name" required autoComplete="off" />
          </div>
          <div className="field full">
            <label htmlFor="st-email">{t("stf_email")} *</label>
            <input id="st-email" name="email" type="email" placeholder="name@example.com" required autoComplete="off" />
          </div>
          <div className="field full">
            <span className="lbl" id="st-role">{t("stf_role")}</span>
            <div className="role-opts" role="radiogroup" aria-labelledby="st-role">
              {ROLES.map((r) => (
                <label key={r} className="role-opt">
                  <input type="radio" name="role" value={r} defaultChecked={r === "TEACHER"} />
                  <span><b>{t(`role_${r}`)}</b><small>{t(`role_hint_${r}`)}</small></span>
                </label>
              ))}
            </div>
          </div>
        </div>
        {state.error && <div className="err" role="alert">{state.error}</div>}
        <div className="row end" style={{ marginTop: 16 }}>
          <button type="button" className="btn ghost" onClick={onClose}>{t("cancel")}</button>
          <button className="btn accent" type="submit" disabled={pending}>{t("stf_new")}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Role picker in the staff table: saves on change, with a toast. */
export function RoleSelect({ id, role, locale }: { id: string; role: string; locale: Locale }) {
  const t = getT(locale);
  const [val, setVal] = useState(role);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <select
      className="sel-s"
      value={val}
      disabled={pending}
      aria-label={t("stf_change_role")}
      onChange={(e) => {
        const next = e.target.value;
        const prev = val;
        setVal(next);
        start(async () => {
          const r = await setStaffRole(id, next, locale);
          if (r.error) { setVal(prev); toast(r.error, "err"); }
          else { toast(r.ok ?? t("stf_role_saved")); router.refresh(); }
        });
      }}
    >
      {ROLES.map((r) => <option key={r} value={r}>{t(`role_${r}`)}</option>)}
    </select>
  );
}

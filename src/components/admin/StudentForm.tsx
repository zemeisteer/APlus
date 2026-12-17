"use client";
import { PhoneInput } from "@/components/PhoneInput";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import { saveStudent, type PwResult } from "@/actions/admin";
import { noReset } from "@/components/noReset";
import { Modal } from "./ui";
import { PasswordModal } from "./controls";
import { toast } from "./feedback";

export type StudentData = {
  id: string; name: string; phone: string; parentPhone: string; school: string; grade: string;
  placementScore: number | null; targetScore: number; notes: string; groupIds: string[];
};

const GRADES = ["g9", "g10", "g11", "g_grad", "g_other"] as const;

/** "New student" / "Edit" button that opens the full student form in a modal. */
export function StudentFormButton({
  locale, groups, student, cls = "btn sm",
}: { locale: Locale; groups: { id: string; name: string }[]; student?: StudentData; cls?: string }) {
  const t = getT(locale);
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState<{ pw: string; id?: string; login?: string } | null>(null);
  const router = useRouter();
  return (
    <>
      <button type="button" className={cls} onClick={() => setOpen(true)}>
        {student ? t("stu_edit") : `+ ${t("stu_new")}`}
      </button>
      {open && (
        <StudentFormModal
          locale={locale}
          groups={groups}
          student={student}
          onClose={() => setOpen(false)}
          onDone={(r) => {
            setOpen(false);
            if (r.password) setPw({ pw: r.password, id: r.studentId, login: r.login });
            else { toast(t("stu_saved")); router.refresh(); }
          }}
        />
      )}
      {pw && <PasswordModal pw={pw.pw} login={pw.login} studentId={pw.id} locale={locale} onClose={() => { setPw(null); router.refresh(); }} />}
    </>
  );
}

function StudentFormModal({
  locale, groups, student, onClose, onDone,
}: { locale: Locale; groups: { id: string; name: string }[]; student?: StudentData; onClose: () => void; onDone: (r: PwResult) => void }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<PwResult, FormData>(saveStudent, {});
  const [picked, setPicked] = useState<string[]>(student?.groupIds ?? []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (state.ok || state.password) onDone(state); }, [state]);
  const s = student;
  return (
    <Modal title={s ? `${t("stu_edit")}: ${s.name}` : t("stu_new")} onClose={onClose} locale={locale} wide>
      <form method="post" onSubmit={noReset(action)} noValidate className="stu-form">
        <input type="hidden" name="locale" value={locale} />
        {s && <input type="hidden" name="id" value={s.id} />}
        <fieldset className="fset">
          <legend>{t("stu_contacts")}</legend>
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="sf-name">{t("fld_name")} *</label>
              <input id="sf-name" name="name" defaultValue={s?.name} required autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="sf-phone">{t("fld_phone")} *</label>
              <PhoneInput id="sf-phone" name="phone" defaultValue={s?.phone} required />
            </div>
            <div className="field">
              <label htmlFor="sf-pphone">{t("fld_parent_phone")}</label>
              <PhoneInput id="sf-pphone" name="parentPhone" defaultValue={s?.parentPhone} />
            </div>
            <div className="field">
              <label htmlFor="sf-school">{t("fld_school")}</label>
              <input id="sf-school" name="school" defaultValue={s?.school} />
            </div>
            <div className="field">
              <label htmlFor="sf-grade">{t("fld_grade")}</label>
              <select id="sf-grade" name="grade" defaultValue={s?.grade ?? ""}>
                <option value="">{t("grade_none")}</option>
                {GRADES.map((g) => <option key={g} value={g}>{t(g)}</option>)}
              </select>
            </div>
          </div>
        </fieldset>
        <fieldset className="fset">
          <legend>{t("stu_study")}</legend>
          <div className="form-grid">
            <div className="field full">
              <span className="lbl" id="sf-groups">{t("fld_groups")}</span>
              {groups.length ? (
                <div className="pills" role="group" aria-labelledby="sf-groups">
                  {groups.map((g) => {
                    const on = picked.includes(g.id);
                    return (
                      <label key={g.id} className={`pill${on ? " on" : ""}`}>
                        <input
                          type="checkbox"
                          name="groups"
                          value={g.id}
                          checked={on}
                          onChange={() => setPicked((p) => (on ? p.filter((x) => x !== g.id) : [...p, g.id]))}
                        />
                        {g.name}
                      </label>
                    );
                  })}
                </div>
              ) : (
                <span className="muted">{t("stu_no_groups")}</span>
              )}
            </div>
            <div className="field">
              <label htmlFor="sf-place">{t("fld_placement")}</label>
              <input id="sf-place" name="placementScore" type="number" min={400} max={1600} step={10} defaultValue={s?.placementScore ?? ""} />
            </div>
            <div className="field">
              <label htmlFor="sf-target">{t("fld_target")}</label>
              <input id="sf-target" name="targetScore" type="number" min={400} max={1600} step={10} defaultValue={s?.targetScore ?? 1400} />
            </div>
            <div className="field full">
              <label htmlFor="sf-notes">{t("fld_notes")}</label>
              <textarea id="sf-notes" name="notes" rows={3} defaultValue={s?.notes} />
            </div>
          </div>
        </fieldset>
        {state.error && <div className="err" role="alert">{state.error}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>{t("cancel")}</button>
          <button className="btn accent" type="submit" disabled={pending}>{s ? t("save") : t("add_student")}</button>
        </div>
      </form>
    </Modal>
  );
}

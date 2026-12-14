"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { getT, dayNames, type Locale } from "@/lib/i18n";
import { saveGroup, addToGroup } from "@/actions/admin";
import { Combobox, Modal, TimeInput, type Opt } from "./ui";
import { toast } from "./feedback";

const WEEK = [1, 2, 3, 4, 5, 6, 0];

export type GroupData = {
  id: string; name: string; courseId: string | null; teacherId: string | null;
  days: number[]; time: string; endTime: string; active: boolean; schedule: string;
};
type Named = { id: string; name: string };

/** The fields of a group: name, course, teacher, weekdays and lesson time. */
export function GroupFields({ locale, g, courses, teachers, defCourse }: { locale: Locale; g?: GroupData; courses: Named[]; teachers: Named[]; defCourse?: string }) {
  const t = getT(locale);
  const D = dayNames(locale);
  const [days, setDays] = useState<number[]>(g?.days ?? []);
  return (
    <>
      <input type="hidden" name="locale" value={locale} />
      {g && <input type="hidden" name="id" value={g.id} />}
      <div className="form-grid">
        <div className="field">
          <label htmlFor="g-name">{t("grp_name")} *</label>
          <input id="g-name" name="name" type="text" maxLength={80} required placeholder="SAT-A1" defaultValue={g?.name} />
        </div>
        <div className="field">
          <label htmlFor="g-course">{t("grp_course")}</label>
          <select id="g-course" name="courseId" defaultValue={g?.courseId ?? defCourse ?? ""}>
            <option value="">—</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span className="hint">{t("grp_course_hint")}</span>
        </div>
        <div className="field">
          <label htmlFor="g-teach">{t("grp_teacher")}</label>
          <select id="g-teach" name="teacherId" defaultValue={g?.teacherId ?? ""}>
            <option value="">{t("grp_unassigned")}</option>
            {teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
        <div className="field full">
          <span className="lbl" id="g-days">{t("grp_days")}</span>
          <div className="pills days" role="group" aria-labelledby="g-days">
            {WEEK.map((d) => {
              const on = days.includes(d);
              return (
                <label key={d} className={`pill${on ? " on" : ""}`}>
                  <input type="checkbox" name="day" value={d} checked={on} onChange={() => setDays((p) => (on ? p.filter((x) => x !== d) : [...p, d]))} />
                  {D[d]}
                </label>
              );
            })}
          </div>
          {g && !g.days.length && g.schedule && <span className="hint">{t("grp_legacy")}: {g.schedule}</span>}
        </div>
        <div className="field">
          <label htmlFor="g-time">{t("grp_time")}</label>
          <TimeInput id="g-time" name="time" defaultValue={g?.time} />
        </div>
        <div className="field">
          <label htmlFor="g-end">{t("grp_end")}</label>
          <TimeInput id="g-end" name="endTime" defaultValue={g?.endTime} />
        </div>
        {g && (
          <label className="row full check">
            <input type="checkbox" name="active" defaultChecked={g.active} /> {t("f_active")}
          </label>
        )}
      </div>
    </>
  );
}

/** "+ New group" button with the form in a modal. */
export function NewGroupButton({ locale, courses, teachers, defCourse, label }: { locale: Locale; courses: Named[]; teachers: Named[]; defCourse?: string; label?: string }) {
  const t = getT(locale);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn sm" onClick={() => setOpen(true)}>+ {label ?? t("grp_new")}</button>
      {open && (
        <Modal title={t("grp_new")} onClose={() => setOpen(false)} locale={locale} wide>
          <form action={saveGroup}>
            <GroupFields locale={locale} courses={courses} teachers={teachers} defCourse={defCourse} />
            <div className="row end" style={{ marginTop: 18 }}>
              <button type="button" className="btn ghost" onClick={() => setOpen(false)}>{t("cancel")}</button>
              <button className="btn accent" type="submit">{t("save")}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/** Pick a student with search and add them to the group. */
export function AddMember({ groupId, locale, options }: { groupId: string; locale: Locale; options: Opt[] }) {
  const t = getT(locale);
  const [sel, setSel] = useState("");
  const [busy, setBusy] = useState(false);
  const [k, setK] = useState(0);
  const router = useRouter();
  return (
    <div className="row add-member">
      <Combobox key={k} name="studentId" options={options} locale={locale} placeholder={t("grp_add_stu")} ariaLabel={t("grp_add_stu")} onChange={setSel} />
      <button
        type="button"
        className="btn sm"
        disabled={!sel || busy}
        onClick={async () => {
          setBusy(true);
          await addToGroup(groupId, [sel], locale);
          setBusy(false);
          setSel("");
          setK((x) => x + 1);
          toast(t("toast_saved"));
          router.refresh();
        }}
      >
        + {t("add")}
      </button>
    </div>
  );
}

"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import { deleteTeacher, saveTeacher, type FormState } from "@/actions/admin";
import { noReset } from "@/components/noReset";
import { Modal } from "./ui";
import { ArmButton } from "./controls";
import { toast } from "./feedback";
import { POSITIONS, SUBJECTS } from "@/lib/teacher-meta";

export type TeacherItem = {
  id: string; name: string; role: string; years: number; satScore: number; students: number;
  hue: number; sortOrder: number; photoId: string | null;
  subjects: string[]; position: string; rwScore: number; mathScore: number;
};

const initials = (n: string) => n.split(" ").map((p) => p[0]).join("").slice(0, 2);

/** Teacher cards with an edit modal (photo, name, subject, experience, SAT score, students, order). */
export function TeacherAdmin({ locale, items }: { locale: Locale; items: TeacherItem[] }) {
  const t = getT(locale);
  const [edit, setEdit] = useState<TeacherItem | "new" | null>(null);
  return (
    <>
      <div className="tgrid">
        {items.map((x) => (
          <article key={x.id} className="tcard-a">
            <div className="tcard-top">
              {x.photoId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="avatar photo" src={`/api/assets/${x.photoId}`} alt="" width={64} height={64} />
              ) : (
                <div className="avatar" style={{ background: `hsl(${x.hue} 80% 76%)` }}>{initials(x.name)}</div>
              )}
              <div>
                <h4>{x.name}</h4>
                <div className="chips">
                  {x.position !== "teacher" && <span className="chip warn">{t(`pos_${x.position}` as "pos_teacher")}</span>}
                  {(x.subjects.length ? x.subjects : [x.role]).map((s) => <span key={s} className="chip">{t(`role_${s}` as "role_rw")}</span>)}
                </div>
              </div>
              <span className="ord" title={t("f_order")}>#{x.sortOrder}</span>
            </div>
            <ul className="tfacts">
              <li>{t("tch_years_n", x.years)}</li>
              <li>{x.rwScore && x.mathScore ? `SAT ${x.satScore} (R&W ${x.rwScore} · Math ${x.mathScore})` : x.satScore ? `SAT ${x.satScore}` : "SAT —"}</li>
              <li>{x.students ? t("tch_students_n", x.students) : <span className="muted">{t("tch_students")}: —</span>}</li>
            </ul>
            <div className="row">
              <button type="button" className="btn sm ghost" onClick={() => setEdit(x)}>{t("edit")}</button>
              <ArmButton action={deleteTeacher.bind(null, x.id, locale)} label={t("del")} locale={locale} confirm={`${t("confirm_del")} — ${x.name}`} />
            </div>
          </article>
        ))}
        <button type="button" className="tcard-a add" onClick={() => setEdit("new")}>
          <span>+</span>{t("add_teacher")}
        </button>
      </div>
      {edit && <TeacherModal locale={locale} x={edit === "new" ? undefined : edit} next={items.length} onClose={() => setEdit(null)} />}
    </>
  );
}

function TeacherModal({ locale, x, next, onClose }: { locale: Locale; x?: TeacherItem; next: number; onClose: () => void }) {
  const t = getT(locale);
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(saveTeacher, {});
  const [preview, setPreview] = useState<string | null>(x?.photoId ? `/api/assets/${x.photoId}` : null);
  useEffect(() => {
    if (state.ok) { toast(state.ok); router.refresh(); onClose(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <Modal title={x ? t("tch_edit") : t("add_teacher")} onClose={onClose} locale={locale} wide>
      <form method="post" onSubmit={noReset(action)} noValidate encType="multipart/form-data">
        <input type="hidden" name="locale" value={locale} />
        {x && <input type="hidden" name="id" value={x.id} />}
        <div className="tform">
          <div className="tphoto">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" className="avatar photo big" />
            ) : (
              <div className="avatar big" style={{ background: `hsl(${x?.hue ?? 200} 80% 76%)` }}>{initials(x?.name ?? "?")}</div>
            )}
            <label className="btn sm ghost file-btn">
              {t("tch_photo")}
              <input
                type="file"
                name="photo"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) setPreview(URL.createObjectURL(f)); }}
              />
            </label>
            {x?.photoId && (
              <label className="check small"><input type="checkbox" name="photo_rm" onChange={(e) => setPreview(e.target.checked ? null : `/api/assets/${x.photoId}`)} /> {t("tch_photo_rm")}</label>
            )}
            <span className="hint">{t("tch_photo_hint")}</span>
          </div>
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="tf-name">{t("col_name")} *</label>
              <input id="tf-name" name="name" type="text" defaultValue={x?.name} placeholder="Aziza Karimova" required minLength={2} maxLength={120} />
            </div>
            <div className="field">
              <label htmlFor="tf-pos">{t("tch_position")}</label>
              <select id="tf-pos" name="position" defaultValue={x?.position ?? "teacher"}>
                {POSITIONS.map((p) => <option key={p} value={p}>{t(`pos_${p}`)}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="tf-years">{t("f_years")}</label>
              <input id="tf-years" name="years" type="number" min={0} max={60} defaultValue={x?.years ?? 1} />
            </div>
            <div className="field full">
              <span className="lbl" id="tf-subj">{t("tch_subjects")}</span>
              <div className="pills" role="group" aria-labelledby="tf-subj">
                {SUBJECTS.map((s) => (
                  <label key={s} className="pill">
                    <input type="checkbox" name="subjects" value={s} defaultChecked={(x?.subjects.length ? x.subjects : [x?.role ?? "rw"]).includes(s)} />
                    {t(`role_${s}`)}
                  </label>
                ))}
              </div>
            </div>
            <div className="field full">
              <span className="lbl">{t("tch_scores")}</span>
              <div className="score-split">
                <label>R&amp;W<input name="rwScore" type="number" min={200} max={800} step={10} defaultValue={x?.rwScore || ""} placeholder="760" aria-label="Reading & Writing" /></label>
                <label>Math<input name="mathScore" type="number" min={200} max={800} step={10} defaultValue={x?.mathScore || ""} placeholder="790" aria-label="Math" /></label>
              </div>
              {x && !x.rwScore && x.satScore > 0 && <input type="hidden" name="satScore" value={x.satScore} />}
              <span className="hint">{t("tch_scores_hint")}</span>
            </div>
            <div className="field full">
              <label htmlFor="tf-stu">{t("tch_students")}</label>
              <input id="tf-stu" name="students" type="number" min={0} defaultValue={x?.students ?? 0} />
              <span className="hint">{t("tch_students_hint")}</span>
            </div>
            <div className="field">
              <label htmlFor="tf-order">{t("f_order")}</label>
              <input id="tf-order" name="sortOrder" type="number" defaultValue={x?.sortOrder ?? next} />
            </div>
            <div className="field">
              <label htmlFor="tf-hue">{t("f_hue")}</label>
              <input id="tf-hue" name="hue" type="number" min={0} max={360} defaultValue={x?.hue ?? 200} />
            </div>
          </div>
        </div>
        {state.error && <div className="err" role="alert">{state.error}</div>}
        <div className="row end" style={{ marginTop: 16 }}>
          <button type="button" className="btn ghost" onClick={onClose}>{t("cancel")}</button>
          <button className="btn accent" type="submit" disabled={pending}>{t("save")}</button>
        </div>
      </form>
    </Modal>
  );
}

"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import { deleteTeacher, saveTeacher, type FormState } from "@/actions/admin";
import { noReset } from "@/components/noReset";
import { Modal } from "./ui";
import { ArmButton } from "./controls";
import { toast } from "./feedback";

export type TeacherItem = {
  id: string; name: string; role: string; years: number; satScore: number; students: number;
  hue: number; sortOrder: number; photoId: string | null;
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
                <span className="chip">{t(x.role === "math" ? "role_math" : "role_rw")}</span>
              </div>
              <span className="ord" title={t("f_order")}>#{x.sortOrder}</span>
            </div>
            <ul className="tfacts">
              <li>{t("tch_years_n", x.years)}</li>
              <li>SAT {x.satScore}</li>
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
      <form onSubmit={noReset(action)} noValidate encType="multipart/form-data">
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
              <input id="tf-name" name="name" defaultValue={x?.name} required />
            </div>
            <div className="field">
              <label htmlFor="tf-role">{t("tch_subject")}</label>
              <select id="tf-role" name="role" defaultValue={x?.role ?? "rw"}>
                <option value="rw">{t("role_rw")}</option>
                <option value="math">{t("role_math")}</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="tf-years">{t("f_years")}</label>
              <input id="tf-years" name="years" type="number" min={0} max={60} defaultValue={x?.years ?? 1} />
            </div>
            <div className="field">
              <label htmlFor="tf-sat">{t("f_sat")}</label>
              <input id="tf-sat" name="satScore" type="number" min={400} max={1600} step={10} defaultValue={x?.satScore ?? 1500} />
            </div>
            <div className="field">
              <label htmlFor="tf-stu">{t("tch_students")}</label>
              <input id="tf-stu" name="students" type="number" min={0} defaultValue={x?.students ?? 0} />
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

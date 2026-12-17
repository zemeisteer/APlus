"use client";
import { PhoneInput } from "@/components/PhoneInput";
import { useActionState, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import { addApplication, setApplicationStatus, type FormState } from "@/actions/admin";
import { noReset } from "@/components/noReset";
import { Modal } from "./ui";
import { toast } from "./feedback";

import { SOURCES } from "@/lib/import-rules";
const STAT = ["NEW", "CONTACTED", "ENROLLED", "DECLINED"] as const;
type Status = (typeof STAT)[number];
const GRADES = ["g9", "g10", "g11", "g_grad", "g_other"] as const;
const TIMES = ["time_m", "time_a", "time_e"] as const;

/** "Add application" for leads that came by phone, Instagram, Telegram or in person. */
export function AddApplicationButton({ locale, courses }: { locale: Locale; courses: { id: string; name: string }[] }) {
  const t = getT(locale);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn sm" onClick={() => setOpen(true)}>+ {t("app_new")}</button>
      {open && <AddApplicationModal locale={locale} courses={courses} onClose={() => setOpen(false)} />}
    </>
  );
}

function AddApplicationModal({ locale, courses, onClose }: { locale: Locale; courses: { id: string; name: string }[]; onClose: () => void }) {
  const t = getT(locale);
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(addApplication, {});
  useEffect(() => {
    if (state.ok) { toast(`${t("app_added")}: ${state.ok}`); router.refresh(); onClose(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <Modal title={t("app_new")} onClose={onClose} locale={locale} wide>
      <p className="muted" style={{ marginTop: 0 }}>{t("app_new_lead")}</p>
      <form method="post" onSubmit={noReset(action)} noValidate>
        <input type="hidden" name="locale" value={locale} />
        <div className="form-grid">
          <div className="field">
            <label htmlFor="ap-name">{t("fld_name")} *</label>
            <input id="ap-name" name="name" type="text" required autoComplete="off" placeholder={t("ap_name_ph")} minLength={2} maxLength={120} />
          </div>
          <div className="field">
            <label htmlFor="ap-phone">{t("fld_phone")} *</label>
            <PhoneInput id="ap-phone" name="phone" required />
          </div>
          <div className="field full">
            <span className="lbl" id="ap-src">{t("app_source")}</span>
            <div className="pills" role="radiogroup" aria-labelledby="ap-src">
              {SOURCES.filter((s) => s !== "WEBSITE").map((s) => (
                <label key={s} className="pill src-pill">
                  <input type="radio" name="source" value={s} defaultChecked={s === "PHONE"} />
                  <span className="pill-dot" aria-hidden="true" />
                  {t(`src_${s}`)}
                </label>
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor="ap-course">{t("fld_course")}</label>
            <select id="ap-course" name="courseId" defaultValue="">
              <option value="">{t("c_unsure")}</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ap-grade">{t("fld_grade")}</label>
            <select id="ap-grade" name="grade" defaultValue="g11">
              {GRADES.map((g) => <option key={g} value={g}>{t(g)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ap-time">{t("fld_time")}</label>
            <select id="ap-time" name="time" defaultValue="time_a">
              {TIMES.map((x) => <option key={x} value={x}>{t(x)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ap-status">{t("fld_status")}</label>
            <select id="ap-status" name="status" defaultValue="NEW">
              {STAT.map((s) => <option key={s} value={s}>{t(`st_${s}`)}</option>)}
            </select>
          </div>
          <div className="field full">
            <label htmlFor="ap-note">{t("fld_note")}</label>
            <textarea id="ap-note" name="note" rows={3} />
          </div>
        </div>
        {state.error && <div className="err" role="alert">{state.error}</div>}
        <div className="row end" style={{ marginTop: 16 }}>
          <button type="button" className="btn ghost" onClick={onClose}>{t("cancel")}</button>
          <button className="btn accent" type="submit" disabled={pending}>{t("app_new")}</button>
        </div>
      </form>
    </Modal>
  );
}

export type BoardCard = {
  id: string; ref: string; name: string; phone: string; phoneText: string; course: string; source: string;
  date: string; status: Status; note: string; studentId: string | null;
};

/** Kanban board: drag a card to another column (or use its select) to change the status. */
export function Board({ locale, cards }: { locale: Locale; cards: BoardCard[] }) {
  const t = getT(locale);
  const router = useRouter();
  const [items, setItems] = useState(cards);
  const [over, setOver] = useState<Status | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [, start] = useTransition();
  useEffect(() => setItems(cards), [cards]);
  const move = (id: string, to: Status) => {
    // The card is re-mounted in its new column, so its dragend never fires: clear the drag state here.
    setDrag(null);
    const c = items.find((x) => x.id === id);
    if (!c || c.status === to) return;
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, status: to } : x)));
    start(async () => {
      try {
        await setApplicationStatus(id, to, locale);
        toast(`${c.ref} → ${t(`st_${to}`)}`);
        router.refresh();
      } catch {
        setItems((xs) => xs.map((x) => (x.id === id ? { ...x, status: c.status } : x)));
        toast(t("toast_err"), "err");
      }
    });
  };
  return (
    <>
      <p className="hint" style={{ margin: "0 0 10px" }}>{t("kb_hint")}</p>
      <div className="kanban">
        {STAT.map((s) => {
          const col = items.filter((x) => x.status === s);
          return (
            <section
              key={s}
              className={`kcol k-${s}${over === s ? " over" : ""}`}
              aria-label={t(`st_${s}`)}
              data-status={s}
              onDragOver={(e) => { e.preventDefault(); setOver(s); }}
              onDragLeave={() => setOver((o) => (o === s ? null : o))}
              onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/plain"); if (id) move(id, s); }}
            >
              <div className="kcol-h"><span>{t(`st_${s}`)}</span><span className="n">{col.length}</span></div>
              {col.map((c) => (
                <article
                  key={c.id}
                  className={`kcard${drag === c.id ? " drag" : ""}`}
                  draggable
                  data-id={c.id}
                  onDragStart={(e) => { e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; setDrag(c.id); }}
                  onDragEnd={() => setDrag(null)}
                >
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <b>{c.name}</b>
                    <span className="mono muted" style={{ fontSize: 11.5 }}>{c.ref}</span>
                  </div>
                  <a className="mono" href={`tel:+${c.phone}`}>{c.phoneText}</a>
                  <div className="meta"><span>{c.course}</span><span>·</span><span>{t(`src_${c.source}` as "src_PHONE")}</span><span>·</span><span>{c.date}</span></div>
                  {c.note && <div className="muted" style={{ fontSize: 12.5 }}>{c.note}</div>}
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <select value={c.status} aria-label={t("kb_move")} onChange={(e) => move(c.id, e.target.value as Status)}>
                      {STAT.map((x) => <option key={x} value={x}>{t(`st_${x}`)}</option>)}
                    </select>
                    {c.studentId && <Link className="btn sm text" href={`/${locale}/admin/students/${c.studentId}`}>{t("is_student")}</Link>}
                  </div>
                </article>
              ))}
              {col.length === 0 && <div className="muted" style={{ textAlign: "center", fontSize: 13, padding: 14 }}>{t("kb_empty")}</div>}
            </section>
          );
        })}
      </div>
    </>
  );
}

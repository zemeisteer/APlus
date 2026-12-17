"use client";
import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import { deleteResult, saveResult, type FormState } from "@/actions/admin";
import { noReset } from "@/components/noReset";
import { Modal } from "./ui";
import { ArmButton } from "./controls";
import { toast } from "./feedback";
import { Pager, usePaged } from "./Pager";

export type ResultItem = { id: string; name: string; year: number; rw: number; math: number; total: number; note: string; certId: string | null };

const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ‘’'`ʻʼ]/g, "");

/** Showcase results: live search, year filter, pages, add/edit form with a score-report picture. */
export function ResultAdmin({ locale, items }: { locale: Locale; items: ResultItem[] }) {
  const t = getT(locale);
  const [q, setQ] = useState("");
  const [year, setYear] = useState("");
  const [edit, setEdit] = useState<ResultItem | "new" | null>(null);
  const years = useMemo(() => [...new Set(items.map((x) => x.year))].sort((a, b) => b - a), [items]);
  const list = useMemo(() => {
    const f = fold(q.trim());
    return items.filter((x) => (!year || String(x.year) === year) && (!f || fold(`${x.name} ${x.note} ${x.total}`).includes(f)));
  }, [items, q, year]);
  const pg = usePaged(list, 10);
  return (
    <>
      <div className="toolbar">
        <input type="search" className="grow" placeholder={t("search_ph")} aria-label={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={year} onChange={(e) => setYear(e.target.value)} aria-label={t("f_year")}>
          <option value="">{t("res_all_years")}</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <span className="spacer" />
        <button type="button" className="btn sm accent" onClick={() => setEdit("new")}>+ {t("res_add")}</button>
      </div>
      <div className="tbl-wrap">
        <table className="rt">
          <thead>
            <tr>
              <th>{t("res_cert_col")}</th><th>{t("col_name")}</th><th className="num">{t("f_year")}</th>
              <th className="num">R&amp;W</th><th className="num">Math</th><th className="num">{t("f_total")}</th><th />
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((r) => (
              <tr key={r.id}>
                <td data-l={t("res_cert_col")}>
                  {r.certId ? (
                    <a href={`/api/assets/${r.certId}`} target="_blank" rel="noopener" title={t("res_view_cert")}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="cert-th" src={`/api/assets/${r.certId}`} alt={t("res_view_cert")} width={56} height={40} loading="lazy" />
                    </a>
                  ) : <span className="muted">—</span>}
                </td>
                <td className="rt-main"><b>{r.name}</b>{r.note && <span className="sub-t">{r.note}</span>}</td>
                <td data-l={t("f_year")} className="num">{r.year}</td>
                <td data-l="R&W" className="num">{r.rw}</td>
                <td data-l="Math" className="num">{r.math}</td>
                <td data-l={t("f_total")} className="num mono"><b>{r.total}</b></td>
                <td className="rt-act">
                  <div className="row" style={{ justifyContent: "flex-end" }}>
                    <button type="button" className="btn sm ghost" onClick={() => setEdit(r)}>{t("edit")}</button>
                    <ArmButton action={deleteResult.bind(null, r.id, locale)} label={t("del")} locale={locale} confirm={`${t("confirm_del")} — ${r.name}`} />
                  </div>
                </td>
              </tr>
            ))}
            {pg.rows.length === 0 && <tr><td colSpan={7} className="empty">{t(items.length ? "nothing_found" : "empty")}</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager {...pg} locale={locale} />
      {edit && <ResultModal locale={locale} x={edit === "new" ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function ResultModal({ locale, x, onClose }: { locale: Locale; x?: ResultItem; onClose: () => void }) {
  const t = getT(locale);
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(saveResult, {});
  const [rw, setRw] = useState(x?.rw ?? 700);
  const [math, setMath] = useState(x?.math ?? 700);
  const [preview, setPreview] = useState<string | null>(x?.certId ? `/api/assets/${x.certId}` : null);
  useEffect(() => {
    if (state.ok) { toast(state.ok); router.refresh(); onClose(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const now = new Date().getFullYear();
  const years = Array.from({ length: 12 }, (_, i) => now + 1 - i);
  if (x && !years.includes(x.year)) years.push(x.year);
  return (
    <Modal title={x ? t("res_edit") : t("res_add")} onClose={onClose} locale={locale} wide>
      <form method="post" onSubmit={noReset(action)} noValidate encType="multipart/form-data">
        <input type="hidden" name="locale" value={locale} />
        {x && <input type="hidden" name="id" value={x.id} />}
        <div className="rform">
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="rs-name">{t("col_name")} *</label>
              <input id="rs-name" name="name" type="text" defaultValue={x?.name} placeholder="A. Karimova" required />
            </div>
            <div className="field">
              <label htmlFor="rs-year">{t("f_year")}</label>
              <select id="rs-year" name="year" defaultValue={x?.year ?? now}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div className="field">
              <span className="lbl">{t("f_total")}</span>
              <div className="total-box"><b>{rw + math}</b><span>/ 1600</span></div>
            </div>
            <div className="field">
              <label htmlFor="rs-rw">Reading &amp; Writing</label>
              <input id="rs-rw" name="rw" type="number" min={200} max={800} step={10} value={rw} onChange={(e) => setRw(Number(e.target.value))} />
            </div>
            <div className="field">
              <label htmlFor="rs-m">Math</label>
              <input id="rs-m" name="math" type="number" min={200} max={800} step={10} value={math} onChange={(e) => setMath(Number(e.target.value))} />
            </div>
            <div className="field full">
              <label htmlFor="rs-note">{t("res_note")}</label>
              <input id="rs-note" name="note" type="text" maxLength={160} defaultValue={x?.note} placeholder={t("res_note_ph")} />
            </div>
          </div>
          <div className="cert-box">
            <span className="lbl">{t("res_cert")}</span>
            <label className={`cert-drop${preview ? " has" : ""}`}>
              {preview
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={preview} alt="" />
                : <span><b>＋</b>{t("res_cert_pick")}</span>}
              <input
                type="file" name="cert" accept="image/png,image/jpeg,image/webp"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) setPreview(URL.createObjectURL(f)); }}
              />
            </label>
            {x?.certId && (
              <label className="check small"><input type="checkbox" name="cert_rm" onChange={(e) => setPreview(e.target.checked ? null : `/api/assets/${x.certId}`)} /> {t("res_cert_rm")}</label>
            )}
            <span className="hint">{t("res_cert_hint")}</span>
          </div>
        </div>
        {state.error && <div className="err" role="alert" style={{ marginTop: 12 }}>{state.error}</div>}
        <div className="row end" style={{ marginTop: 16 }}>
          <button type="button" className="btn ghost" onClick={onClose}>{t("cancel")}</button>
          <button className="btn accent" type="submit" disabled={pending}>{t("save")}</button>
        </div>
      </form>
    </Modal>
  );
}

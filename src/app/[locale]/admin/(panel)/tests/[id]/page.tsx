import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireAdminRole } from "@/lib/staff";
import { LOCALES, type LText } from "@/lib/i18n";
import { saveTest } from "@/actions/admin";

export default async function TestEdit({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireAdminRole(locale);
  const { id } = await params;
  const test = await db.test.findUnique({ where: { id }, include: { questions: true } });
  if (!test) notFound();
  const questions = await db.question.findMany({ where: { active: true }, orderBy: [{ section: "asc" }, { createdAt: "asc" }] });
  const picked = new Set(test.questions.map((q) => q.questionId));
  const title = test.title as LText;
  return (
    <>
      <div className="ahead"><h2>{t("edit")}: {title[locale] || title.en}</h2></div>
      <form className="panel" action={saveTest}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={test.id} />
        <input type="hidden" name="pickedSent" value="1" />
        <div className="form-grid">
          {LOCALES.map((l) => (
            <div className="field" key={l}>
              <label htmlFor={`t-${l}`}>{t("t_title", l.toUpperCase())}</label>
              <input id={`t-${l}`} name={`title_${l}`} type="text" defaultValue={title[l] ?? ""} />
            </div>
          ))}
          <div className="field">
            <label htmlFor="t-min">{t("t_min_classic")}</label>
            <input id="t-min" name="minutes" type="number" min={1} max={300} defaultValue={test.minutes} />
          </div>
          <div className="field">
            <label htmlFor="t-kind">{t("t_kind")}</label>
            <select id="t-kind" name="kind" defaultValue={test.kind}>
              <option value="PLACEMENT">{t("kind_PLACEMENT")}</option>
              <option value="MOCK">{t("kind_MOCK")}</option>
            </select>
          </div>
          <div className="field full"><label className="row" style={{ gap: 10 }}><input type="checkbox" name="published" defaultChecked={test.published} /> {t("published")}</label></div>
          <fieldset className="field full" style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px" }}>
            <legend className="lbl" style={{ padding: "0 6px" }}>{t("t_modular_h")}</legend>
            <label className="row" style={{ gap: 10 }}><input type="checkbox" name="modular" defaultChecked={test.modular} /> {t("t_modular")}</label>
            <p className="muted" style={{ fontSize: 13 }}>{t("t_modular_hint")}</p>
            <div className="form-grid">
              <div className="field"><label htmlFor="t-rws">{t("t_rw_size")}</label><input id="t-rws" name="rwModuleSize" type="number" min={1} max={60} defaultValue={test.rwModuleSize} /></div>
              <div className="field"><label htmlFor="t-rwm">{t("t_rw_min")}</label><input id="t-rwm" name="rwModuleMin" type="number" min={1} max={120} defaultValue={test.rwModuleMin} /></div>
              <div className="field"><label htmlFor="t-ms">{t("t_m_size")}</label><input id="t-ms" name="mathModuleSize" type="number" min={1} max={60} defaultValue={test.mathModuleSize} /></div>
              <div className="field"><label htmlFor="t-mm">{t("t_m_min")}</label><input id="t-mm" name="mathModuleMin" type="number" min={1} max={120} defaultValue={test.mathModuleMin} /></div>
            </div>
          </fieldset>
          <div className="field full"><label className="row" style={{ gap: 10 }}><input type="checkbox" name="useAll" defaultChecked={test.useAllQuestions} /> {t("t_use_all")}</label></div>
          <div className="field full">
            <span className="lbl">{t("t_pick")} ({picked.size})</span>
            <span className="muted" style={{ fontSize: 13 }}>{t("t_pick_hint")}</span>
            <div className="qpick">
              {questions.map((q) => (
                <label key={q.id}>
                  <input type="checkbox" name="q" value={q.id} defaultChecked={picked.has(q.id)} />
                  <span className="chip">{q.section === "RW" ? "R&W" : "Math"}</span>
                  <span className="chip">{t(`d_${q.difficulty}`)}</span>
                  <span>{q.stem.length > 140 ? q.stem.slice(0, 140) + "…" : q.stem}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
        <div className="row end" style={{ marginTop: 20 }}>
          <Link className="btn ghost" href={`/${locale}/admin/tests`}>{t("cancel")}</Link>
          <button className="btn accent" type="submit">{t("save")}</button>
        </div>
      </form>
    </>
  );
}

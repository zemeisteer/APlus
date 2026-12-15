import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { type LText } from "@/lib/i18n";
import { aiEnabled } from "@/lib/ai";
import { LangFields } from "@/components/admin/LangFields";
import { TestSource } from "@/components/admin/TestSource";
import { saveTest } from "@/actions/admin";
import { loadKeys } from "@/lib/keys";

export default async function TestEdit({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireArea(locale, "tests");
  await loadKeys();
  const { id } = await params;
  const test = await db.test.findUnique({ where: { id }, include: { questions: true } });
  if (!test) notFound();
  const questions = await db.question.findMany({ where: { active: true, draft: false }, orderBy: [{ section: "asc" }, { createdAt: "asc" }], select: { id: true, section: true, difficulty: true, topic: true, stem: true, type: true, options: true, answer: true, imageId: true } });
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
          <div className="field full"><LangFields prefix="title" id="t" label={t("t_name")} values={title} locale={locale} ai={aiEnabled()} maxLength={120} /></div>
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
            <details className="explain"><summary>{t("t_adaptive_h")}</summary><p>{t("t_adaptive_txt")}</p></details>
            <div className="form-grid">
              <div className="field"><label htmlFor="t-rws">{t("t_rw_size")}</label><input id="t-rws" name="rwModuleSize" type="number" min={1} max={60} defaultValue={test.rwModuleSize} /></div>
              <div className="field"><label htmlFor="t-rwm">{t("t_rw_min")}</label><input id="t-rwm" name="rwModuleMin" type="number" min={1} max={120} defaultValue={test.rwModuleMin} /></div>
              <div className="field"><label htmlFor="t-ms">{t("t_m_size")}</label><input id="t-ms" name="mathModuleSize" type="number" min={1} max={60} defaultValue={test.mathModuleSize} /></div>
              <div className="field"><label htmlFor="t-mm">{t("t_m_min")}</label><input id="t-mm" name="mathModuleMin" type="number" min={1} max={120} defaultValue={test.mathModuleMin} /></div>
            </div>
          </fieldset>
          <TestSource
            locale={locale}
            bank={questions}
            useAll={test.useAllQuestions}
            diffs={test.bankDifficulties}
            topics={test.bankTopics}
            picked={[...picked]}
            modular={test.modular}
            sizes={{ RW: test.rwModuleSize, MATH: test.mathModuleSize }}
          />
        </div>
        <div className="row end" style={{ marginTop: 20 }}>
          <Link className="btn ghost" href={`/${locale}/admin/tests`}>{t("cancel")}</Link>
          <button className="btn accent" type="submit">{t("save")}</button>
        </div>
      </form>
    </>
  );
}

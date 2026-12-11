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
            <label htmlFor="t-min">{t("minutes")}</label>
            <input id="t-min" name="minutes" type="number" min={1} max={300} defaultValue={test.minutes} />
          </div>
          <div className="field full"><label className="row" style={{ gap: 10 }}><input type="checkbox" name="published" defaultChecked={test.published} /> {t("published")}</label></div>
          <div className="field full"><label className="row" style={{ gap: 10 }}><input type="checkbox" name="useAll" defaultChecked={test.useAllQuestions} /> {t("t_use_all")}</label></div>
          <div className="field full">
            <span className="lbl">{t("t_pick")} ({picked.size})</span>
            <span className="muted" style={{ fontSize: 13 }}>{t("t_pick_hint")}</span>
            <div className="qpick">
              {questions.map((q) => (
                <label key={q.id}>
                  <input type="checkbox" name="q" value={q.id} defaultChecked={picked.has(q.id)} />
                  <span className="chip">{q.section === "RW" ? "R&W" : "Math"}</span>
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

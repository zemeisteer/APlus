import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { can, isAdminRole, requireArea } from "@/lib/staff";
import { loadKeys } from "@/lib/keys";
import { aiEnabled } from "@/lib/ai";
import { AiQuestions } from "@/components/admin/AiQuestions";
import { L } from "@/lib/i18n";
import { testQuestionIds } from "@/lib/tests";
import { SavedNote } from "@/components/admin/controls";
import { createTest } from "@/actions/admin";

export default async function Tests({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireArea(locale, "tests");
  await loadKeys();
  const tests = await db.test.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { attempts: { where: { status: "SUBMITTED" } } } } } });
  const counts = await Promise.all(tests.map((x) => testQuestionIds(x).then((ids) => ids.length)));
  const topics = (await db.question.findMany({ where: { topic: { not: "" } }, distinct: ["topic"], select: { topic: true }, orderBy: { topic: "asc" } })).map((x) => x.topic);
  const bank = await db.question.count({ where: { active: true, draft: false } });
  const ai = aiEnabled();
  return (
    <>
      <div className="ahead">
        <div>
          <h2>{t("ad_tests")}</h2>
          <p className="sub-t">{t("tl_lead", tests.length, bank)}</p>
        </div>
        <div className="row">
          {can(me, "questions") && (
            <>
              <AiQuestions locale={locale} enabled={ai} topics={topics} canSetup={isAdminRole(me)} />
              {ai && <AiQuestions locale={locale} enabled start="pdf" label={t("q_import")} topics={topics} />}
            </>
          )}
          <form action={createTest}>
            <input type="hidden" name="locale" value={locale} />
            <button className="btn sm accent" type="submit">+ {t("t_new")}</button>
          </form>
        </div>
      </div>
      <SavedNote show={!!(await searchParams).saved} locale={locale} />
      <div className="tlist">
        {tests.map((x, i) => (
          <article key={x.id} className={`tl-card${x.published ? " pub" : ""}`}>
            <div className="tl-top">
              <span className={`chip ${x.kind === "PLACEMENT" ? "warn" : ""}`}>{t(`kind_${x.kind}`)}</span>
              {x.modular && <span className="chip">{t("t_modular_short")}</span>}
              <span className={`tl-state ${x.published ? "on" : ""}`}>{x.published ? `● ${t("published")}` : `○ ${t("tl_draft")}`}</span>
            </div>
            <h3>{L(x.title, locale)}</h3>
            <dl className="tl-facts">
              <div><dt>{t("q_count")}</dt><dd>{counts[i]}{x.useAllQuestions ? <small> · {t("all_bank")}</small> : null}</dd></div>
              <div><dt>{t("minutes")}</dt><dd>{x.modular ? 2 * (x.rwModuleMin + x.mathModuleMin) : x.minutes}</dd></div>
              <div><dt>{t("attempts")}</dt><dd>{x._count.attempts}</dd></div>
            </dl>
            <Link className="btn sm ghost" href={`/${locale}/admin/tests/${x.id}`}>{t("edit")} →</Link>
          </article>
        ))}
        {tests.length === 0 && <div className="empty">{t("empty")}</div>}
      </div>
      {can(me, "questions") && (
        <p className="muted" style={{ fontSize: 13, marginTop: 18 }}>
          {t("tl_bank_hint")} <Link href={`/${locale}/admin/questions`}>{t("bank_h")} →</Link>
        </p>
      )}
    </>
  );
}

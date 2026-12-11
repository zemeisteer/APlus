import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireAdminRole } from "@/lib/staff";
import { L } from "@/lib/i18n";
import { testQuestionIds } from "@/lib/tests";
import { SavedNote } from "@/components/admin/controls";
import { createTest } from "@/actions/admin";

export default async function Tests({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireAdminRole(locale);
  const tests = await db.test.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { attempts: { where: { status: "SUBMITTED" } } } } } });
  const counts = await Promise.all(tests.map((x) => testQuestionIds(x).then((ids) => ids.length)));
  return (
    <>
      <div className="ahead">
        <h2>{t("ad_tests")}</h2>
        <form action={createTest}>
          <input type="hidden" name="locale" value={locale} />
          <button className="btn sm" type="submit">{t("t_new")}</button>
        </form>
      </div>
      <SavedNote show={!!(await searchParams).saved} locale={locale} />
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr><th>{t("col_test")}</th><th className="num">{t("q_count")}</th><th className="num">{t("minutes")}</th><th>{t("published")}</th><th className="num">{t("attempts")}</th><th /></tr>
          </thead>
          <tbody>
            {tests.map((x, i) => (
              <tr key={x.id}>
                <td><b>{L(x.title, locale)}</b><div className="muted" style={{ fontSize: 12 }}>{t(`kind_${x.kind}`)}{x.modular && <> · {t("t_modular_short")}</>}</div></td>
                <td className="num">{counts[i]}{x.useAllQuestions ? ` (${t("all_bank")})` : ""}</td>
                <td className="num">{x.modular ? 2 * (x.rwModuleMin + x.mathModuleMin) : x.minutes}</td>
                <td>{x.published ? <span className="chip good">{t("published")}</span> : <span className="chip">—</span>}</td>
                <td className="num">{x._count.attempts}</td>
                <td><Link className="btn sm ghost" href={`/${locale}/admin/tests/${x.id}`}>{t("edit")}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

import { db } from "@/lib/db";
import { can, requireArea } from "@/lib/staff";
import { resolveLocale } from "@/lib/locale";
import { L } from "@/lib/i18n";
import { IMPORT_COLUMNS } from "@/lib/question-import";
import { ImportForm } from "@/components/admin/ImportForm";

export default async function ImportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireArea(locale, "questions");
  // Only administrators edit test contents.
  const tests = can(me, "tests") ? await db.test.findMany({ where: { useAllQuestions: false }, orderBy: { sortOrder: "asc" } }) : [];
  return (
    <>
      <div className="ahead">
        <h2>{t("imp_h")}</h2>
        <a className="btn sm ghost" href="/api/admin/question-template" download>{t("imp_tpl")}</a>
      </div>
      <div className="panel">
        <p className="muted" style={{ marginTop: 0 }}>{t("imp_hint")}</p>
        <p className="mono" style={{ fontSize: 12, wordBreak: "break-word" }}>{IMPORT_COLUMNS.join(", ")}</p>
        <ImportForm locale={locale} tests={tests.map((x) => ({ id: x.id, name: L(x.title, locale) }))} />
      </div>
    </>
  );
}

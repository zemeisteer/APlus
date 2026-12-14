import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { TeacherAdmin } from "@/components/admin/TeacherAdmin";
import { ArmButton } from "@/components/admin/controls";
import { deleteResult, saveResult } from "@/actions/admin";

export default async function Content({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireArea(locale, "content");
  const [teachers, results] = await Promise.all([
    db.teacher.findMany({ orderBy: { sortOrder: "asc" } }),
    db.showcaseResult.findMany({ orderBy: { total: "desc" } }),
  ]);
  return (
    <>
      <div className="ahead"><h2>{t("ad_content")}</h2></div>
      <section className="panel" style={{ marginBottom: 22 }}>
        <h3>{t("tch_card_h")}</h3>
        <p className="muted" style={{ marginTop: 0 }}>{t("tch_lead_adm")}</p>
        <TeacherAdmin
          locale={locale}
          items={teachers.map((x) => ({ id: x.id, name: x.name, role: x.role, years: x.years, satScore: x.satScore, students: x.students, hue: x.hue, sortOrder: x.sortOrder, photoId: x.photoId }))}
        />
      </section>
      <section className="panel">
        <h3>{t("results_h")}</h3>
        <div className="tbl-wrap" style={{ marginBottom: 14 }}>
          <table>
            <thead><tr><th>{t("col_name")}</th><th className="num">{t("f_year")}</th><th className="num">R&amp;W</th><th className="num">Math</th><th className="num">{t("f_total")}</th><th /></tr></thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.name}</b></td><td className="num">{r.year}</td><td className="num">{r.rw}</td><td className="num">{r.math}</td>
                  <td className="num mono"><b>{r.total}</b></td>
                  <td><ArmButton action={deleteResult.bind(null, r.id, locale)} label={t("del")} locale={locale} confirm={`${t("confirm_del")} — ${r.name}`} /></td>
                </tr>
              ))}
              {results.length === 0 && <tr><td colSpan={6} className="empty">{t("empty")}</td></tr>}
            </tbody>
          </table>
        </div>
        <form action={saveResult} className="toolbar" style={{ margin: 0 }}>
          <input type="hidden" name="locale" value={locale} />
          <input type="text" name="name" placeholder={t("col_name")} aria-label={t("col_name")} required />
          <input type="number" name="year" placeholder={t("f_year")} aria-label={t("f_year")} style={{ minWidth: 0, width: 100 }} />
          <input type="number" name="rw" placeholder="R&W" aria-label="R&W" min={200} max={800} step={10} style={{ minWidth: 0, width: 100 }} />
          <input type="number" name="math" placeholder="Math" aria-label="Math" min={200} max={800} step={10} style={{ minWidth: 0, width: 100 }} />
          <button className="btn sm" type="submit">{t("add_result")}</button>
        </form>
      </section>
    </>
  );
}

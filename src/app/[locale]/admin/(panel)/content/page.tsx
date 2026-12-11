import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireAdminRole } from "@/lib/staff";
import { ArmButton } from "@/components/admin/controls";
import { deleteResult, deleteTeacher, saveResult, saveTeacher } from "@/actions/admin";

export default async function Content({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireAdminRole(locale);
  const [teachers, results] = await Promise.all([
    db.teacher.findMany({ orderBy: { sortOrder: "asc" } }),
    db.showcaseResult.findMany({ orderBy: { total: "desc" } }),
  ]);
  return (
    <>
      <div className="ahead"><h2>{t("ad_content")}</h2></div>
      <section className="panel" style={{ marginBottom: 22 }}>
        <h3>{t("teachers_h")}</h3>
        <div className="stack" style={{ gap: 10 }}>
          {teachers.map((x) => (
            <form key={x.id} action={saveTeacher} className="toolbar" style={{ margin: 0 }}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={x.id} />
              <input type="text" name="name" defaultValue={x.name} aria-label={t("col_name")} />
              <select name="role" defaultValue={x.role} aria-label={t("f_role")} style={{ minWidth: 0 }}>
                <option value="math">Math</option>
                <option value="rw">R&amp;W</option>
              </select>
              <input type="number" name="years" defaultValue={x.years} aria-label={t("f_years")} title={t("f_years")} style={{ minWidth: 0, width: 80 }} />
              <input type="number" name="satScore" defaultValue={x.satScore} aria-label={t("f_sat")} title={t("f_sat")} style={{ minWidth: 0, width: 100 }} />
              <input type="number" name="hue" defaultValue={x.hue} aria-label={t("f_hue")} title={t("f_hue")} style={{ minWidth: 0, width: 80 }} />
              <input type="number" name="sortOrder" defaultValue={x.sortOrder} aria-label={t("f_order")} title={t("f_order")} style={{ minWidth: 0, width: 70 }} />
              <button className="btn sm ghost" type="submit">{t("save")}</button>
              <ArmButton action={deleteTeacher.bind(null, x.id, locale)} label={t("del")} locale={locale} />
            </form>
          ))}
        </div>
        <h4 className="sub">{t("add_teacher")}</h4>
        <form action={saveTeacher} className="toolbar" style={{ margin: 0 }}>
          <input type="hidden" name="locale" value={locale} />
          <input type="text" name="name" placeholder={t("col_name")} aria-label={t("col_name")} required />
          <select name="role" aria-label={t("f_role")} style={{ minWidth: 0 }}>
            <option value="math">Math</option>
            <option value="rw">R&amp;W</option>
          </select>
          <input type="number" name="years" placeholder={t("f_years")} aria-label={t("f_years")} style={{ minWidth: 0, width: 120 }} />
          <input type="number" name="satScore" placeholder={t("f_sat")} aria-label={t("f_sat")} style={{ minWidth: 0, width: 110 }} />
          <input type="number" name="hue" placeholder="0–360" aria-label={t("f_hue")} style={{ minWidth: 0, width: 90 }} />
          <button className="btn sm" type="submit">{t("add_teacher")}</button>
        </form>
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
                  <td><ArmButton action={deleteResult.bind(null, r.id, locale)} label={t("del")} locale={locale} /></td>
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

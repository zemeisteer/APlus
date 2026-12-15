import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { TeacherAdmin } from "@/components/admin/TeacherAdmin";
import { ResultAdmin } from "@/components/admin/ResultAdmin";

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
          items={teachers.map((x) => ({ id: x.id, name: x.name, role: x.role, years: x.years, satScore: x.satScore, students: x.students, hue: x.hue, sortOrder: x.sortOrder, photoId: x.photoId, subjects: x.subjects, position: x.position, rwScore: x.rwScore, mathScore: x.mathScore }))}
        />
      </section>
      <section className="panel">
        <h3>{t("results_h")}</h3>
        <ResultAdmin locale={locale} items={results.map((r) => ({ id: r.id, name: r.name, year: r.year, rw: r.rw, math: r.math, total: r.total, note: r.note, certId: r.certId }))} />
      </section>
    </>
  );
}

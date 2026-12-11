import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { CourseCard } from "@/components/cards";
import { getT, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("courses_h") };
}

export default async function Courses({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const courses = await db.course.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return (
    <div className="wrap">
      <div className="page-head">
        <h2>{t("courses_h")}</h2>
        <p>{t("co_lead")}</p>
      </div>
      <div className="cards" style={{ marginTop: 26 }}>
        {courses.map((c) => <CourseCard key={c.id} c={c} locale={locale} />)}
      </div>
      <div className="section" style={{ paddingBottom: 70 }}>
        <h2 style={{ marginBottom: 18 }}>{t("faq_h")}</h2>
        {(["1", "2", "3", "4"] as const).map((i) => (
          <details className="faq" key={i}>
            <summary>{t(`faq${i}q`)}</summary>
            <p>{t(`faq${i}a`)}</p>
          </details>
        ))}
      </div>
    </div>
  );
}

import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { TeacherCard } from "@/components/cards";
import { getT, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("tch_h") };
}

export default async function Teachers({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const teachers = await db.teacher.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  return (
    <div className="wrap">
      <div className="page-head">
        <h2>{t("tch_h")}</h2>
        <p>{t("tch_lead")}</p>
      </div>
      <div className="cards" style={{ margin: "26px 0 70px" }}>
        {teachers.map((x) => <TeacherCard key={x.id} x={x} locale={locale} />)}
        {teachers.length === 0 && <div className="empty">{t("empty")}</div>}
      </div>
    </div>
  );
}

import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { getSettings } from "@/lib/settings";
import { getT, isLocale, L } from "@/lib/i18n";
import { ApplyForm } from "@/components/public/ApplyForm";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("ap_h") };
}

export default async function Apply({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ course?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const [s, courses] = await Promise.all([
    getSettings(),
    db.course.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
  ]);
  const preset = (await searchParams).course ?? "";
  return (
    <div className="wrap">
      <div className="page-head">
        <h2>{t("ap_h")}</h2>
        <p>{t("ap_lead")}</p>
      </div>
      <div className="split">
        <ApplyForm locale={locale} courses={courses.map((c) => ({ id: c.id, name: L(c.name, locale) }))} preset={courses.some((c) => c.id === preset) ? preset : ""} />
        <aside className="panel">
          <h3>{t("next_h")}</h3>
          <ol className="nextlist">
            <li>{t("n1")}</li>
            <li>{t("n2")}</li>
            <li>{t("n3")}</li>
          </ol>
          <div className="contact">
            <div><b>{t("c_phone")}:</b> {s.phone}</div>
            <div><b>{t("c_hours")}:</b> {s.hours}</div>
            <div><b>{t("c_addr")}:</b> {L(s.address, locale)}</div>
          </div>
        </aside>
      </div>
    </div>
  );
}

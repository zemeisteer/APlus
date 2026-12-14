import Link from "next/link";
import { db } from "@/lib/db";
import { requireStudent } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { dayKey, keyToDate } from "@/lib/dates";
import { getT, isLocale } from "@/lib/i18n";
import { Practice } from "@/components/student/Practice";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("pr_h") };
}

export default async function PracticePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const s = await requireStudent(locale);
  const today = await db.activityDay.findUnique({ where: { studentId_day: { studentId: s.id, day: keyToDate(dayKey()) } } });
  return (
    <div className="wrap">
      <div className="page-head">
        <div className="ahead" style={{ margin: 0 }}>
          <h2>{t("pr_h")}</h2>
          <Link className="btn ghost sm" href={`/${locale}/cabinet`}>{t("r_back")}</Link>
        </div>
        <p>{t("pr_lead")}</p>
      </div>
      <Practice locale={locale} initialToday={today?.questions ?? 0} calcKey={process.env.DESMOS_API_KEY || undefined} />
    </div>
  );
}

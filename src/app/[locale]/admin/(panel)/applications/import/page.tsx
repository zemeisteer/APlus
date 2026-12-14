import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { can } from "@/lib/staff";
import { ImportWizard } from "@/components/admin/ImportWizard";

export default async function ImportApplications({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireAdmin(locale);
  if (!can(me, "applications")) notFound();
  return (
    <>
      <div className="ahead">
        <h2>{t("io_h_applications")}</h2>
        <Link className="btn sm ghost" href={`/${locale}/admin/applications`}>{t("back")}</Link>
      </div>
      <div className="lead-box"><p>{t("io_lead")}</p></div>
      <ImportWizard kind="applications" locale={locale} />
    </>
  );
}

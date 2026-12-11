import { requireAdmin } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { StaffPasswordForm } from "@/components/admin/controls";

export default async function Account({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireAdmin(locale);
  return (
    <>
      <div className="ahead"><h2>{t("ad_account")}</h2></div>
      <div className="chips" style={{ marginBottom: 16 }}>
        <span className="chip">{me.name}</span>
        <span className="chip mono">{me.email}</span>
        <span className="chip">{t(`role_${me.role}`)}</span>
      </div>
      <h3>{t("acc_h")}</h3>
      <StaffPasswordForm locale={locale} must={me.mustChangePassword} />
    </>
  );
}

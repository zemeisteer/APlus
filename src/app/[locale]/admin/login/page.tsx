import { redirect } from "next/navigation";
import { resolveLocale } from "@/lib/locale";
import { getAdmin } from "@/lib/auth";
import { AdminLoginForm } from "@/components/admin/LoginForm";

export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLogin({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  if (await getAdmin()) redirect(`/${locale}/admin`);
  return (
    <div className="wrap">
      <div className="page-head"><h2>{t("adm_h")}</h2></div>
      <AdminLoginForm locale={locale} />
    </div>
  );
}

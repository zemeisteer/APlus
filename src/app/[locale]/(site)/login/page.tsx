import { redirect } from "next/navigation";
import { resolveLocale } from "@/lib/locale";
import { getStudent } from "@/lib/auth";
import { getT, isLocale } from "@/lib/i18n";
import { LoginForm, RegisterForm } from "@/components/student/AuthForms";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("login_h") };
}

export default async function Login({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ deleted?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  if (await getStudent()) redirect(`/${locale}/cabinet`);
  return (
    <div className="wrap">
      <div className="page-head"><h2>{t("nav_cabinet")}</h2></div>
      {(await searchParams).deleted && <div className="note" role="status" style={{ marginTop: 20 }}>{t("del_done")}</div>}
      <div className="two" style={{ margin: "26px 0 70px", alignItems: "start" }}>
        <LoginForm locale={locale} />
        <RegisterForm locale={locale} />
      </div>
    </div>
  );
}

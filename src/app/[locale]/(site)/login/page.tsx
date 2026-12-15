import Link from "next/link";
import { redirect } from "next/navigation";
import { resolveLocale } from "@/lib/locale";
import { getStudent } from "@/lib/auth";
import { getT, isLocale } from "@/lib/i18n";
import { AuthTabs } from "@/components/student/AuthTabs";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("login_h") };
}

export default async function Login({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ deleted?: string; tab?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  if (await getStudent()) redirect(`/${locale}/cabinet`);
  const sp = await searchParams;
  const perks = [t("auth_b1"), t("auth_b2"), t("auth_b3"), t("auth_b4")];
  return (
    <div className="wrap">
      {sp.deleted && <div className="note" role="status" style={{ marginTop: 20 }}>{t("del_done")}</div>}
      <div className="auth">
        <section className="auth-side">
          <span className="eyebrow">{t("nav_cabinet")}</span>
          <h1>{t("auth_title")}</h1>
          <p>{t("auth_lead")}</p>
          <ul className="auth-perks">
            {perks.map((p) => <li key={p}>{p}</li>)}
          </ul>
          <Link className="auth-staff" href={`/${locale}/admin/login`}>{t("auth_staff")} →</Link>
        </section>
        <AuthTabs locale={locale} start={sp.tab === "register" ? "register" : "login"} />
      </div>
    </div>
  );
}

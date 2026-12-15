import Link from "next/link";
import { redirect } from "next/navigation";
import { resolveLocale } from "@/lib/locale";
import { getAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { LOCALES } from "@/lib/i18n";
import { AdminLoginForm } from "@/components/admin/LoginForm";

export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLogin({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ reset?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  if (await getAdmin()) redirect(`/${locale}/admin`);
  const s = await getSettings();
  return (
    <main className="alogin">
      <div className="alogin-card">
        <div className="alogin-head">
          <Link className="abrand dark" href={`/${locale}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {s.logoId ? <img src={`/api/assets/${s.logoId}`} alt="" width={30} height={30} /> : <span className="bm" />}
            <span><b>{s.name}</b><small>{t("adm_panel")}</small></span>
          </Link>
          <div className="langs" role="group" aria-label="Language">
            {LOCALES.map((l) => <a key={l} href={`/${l}/admin/login`} aria-current={l === locale} hrefLang={l}>{l.toUpperCase()}</a>)}
          </div>
        </div>
        <h2>{t("adm_h")}</h2>
        <AdminLoginForm locale={locale} notice={(await searchParams).reset ? t("tf_reset_done") : undefined} />
      </div>
    </main>
  );
}

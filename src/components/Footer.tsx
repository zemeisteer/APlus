import Link from "next/link";
import { getT, L, type Locale } from "@/lib/i18n";
import { NAV } from "@/lib/nav";

type S = { name: string; phone: string; hours: string; address: unknown; logoId?: string | null };

export function Footer({ locale, settings: s }: { locale: Locale; settings: S }) {
  const t = getT(locale);
  return (
    <footer className="site">
      <div className="wrap">
        <div className="ft">
          <div>
            <Link className="logo" href={`/${locale}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {s.logoId ? <img className="lg" src={`/api/assets/${s.logoId}`} alt="" width={32} height={32} loading="lazy" /> : <span className="bm" />}
              <span className="nm">{s.name}</span>
            </Link>
            <p className="muted" style={{ marginTop: 12, maxWidth: "34ch" }}>{t("cta_p")}</p>
          </div>
          <div>
            <h2 className="fth">{t("ft_menu")}</h2>
            {NAV.map(([href, key]) => (
              <Link key={key} href={`/${locale}${href}`}>{t(key)}</Link>
            ))}
            <Link href={`/${locale}/apply`}>{t("nav_apply")}</Link>
            <Link href={`/${locale}/admin`}>{t("ft_admin")}</Link>
          </div>
          <div>
            <h2 className="fth">{t("ft_contact")}</h2>
            <div>{s.phone}</div>
            <div>{s.hours}</div>
            <div>{L(s.address, locale)}</div>
          </div>
        </div>
        <p className="fine">© {new Date().getFullYear()} {s.name} · <Link href={`/${locale}/privacy`}>{t("ft_privacy")}</Link></p>
      </div>
    </footer>
  );
}

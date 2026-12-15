import Link from "next/link";
import { getT, L, type Locale } from "@/lib/i18n";
import { NAV } from "@/lib/nav";

type S = { name: string; phone: string; hours: string; address: unknown; logoId?: string | null; tagline?: unknown; email?: string; telegram?: string; instagram?: string };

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
            <p className="muted" style={{ marginTop: 12, maxWidth: "34ch" }}>{L(s.tagline, locale) || t("cta_p")}</p>
            {(s.telegram || s.instagram) && (
              <div className="ft-social">
                {s.telegram && <a href={`https://t.me/${s.telegram}`} target="_blank" rel="noopener noreferrer">Telegram</a>}
                {s.instagram && <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noopener noreferrer">Instagram</a>}
              </div>
            )}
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
            {s.email && <a href={`mailto:${s.email}`}>{s.email}</a>}
          </div>
        </div>
        <p className="fine">© {new Date().getFullYear()} {s.name} · <Link href={`/${locale}/privacy`}>{t("ft_privacy")}</Link></p>
      </div>
    </footer>
  );
}

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getT, LOCALES, type Locale } from "@/lib/i18n";
import { NAV } from "@/lib/nav";


export function Header({ locale, name, logoId }: { locale: Locale; name: string; logoId?: string | null }) {
  const t = getT(locale);
  const path = usePathname() || `/${locale}`;
  const rest = path.replace(/^\/(uz|en|ru)(?=\/|$)/, "");
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const isCur = (href: string) => (href === "" ? rest === "" : rest === href || rest.startsWith(href + "/"));
  return (
    <header className="site">
      <div className="wrap bar">
        <Link className="logo" href={`/${locale}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logoId ? <img className="lg" src={`/api/assets/${logoId}`} alt="" width={32} height={32} /> : <span className="bm" />}
          <span className="nm">{name}</span>
        </Link>
        <nav className={`main${open ? " open" : ""}`} aria-label="Main">
          {NAV.filter(([href]) => href !== "/cabinet").map(([href, key]) => (
            <Link key={key} href={`/${locale}${href}`} aria-current={isCur(href) ? "page" : undefined}>
              {t(key)}
            </Link>
          ))}
          <Link className="only-m" href={`/${locale}/cabinet`} aria-current={isCur("/cabinet") ? "page" : undefined}>
            {t("nav_cabinet")}
          </Link>
          <Link className="only-m" href={`/${locale}/apply`} aria-current={isCur("/apply") ? "page" : undefined}>
            {t("nav_apply")}
          </Link>
        </nav>
        <span className="spacer" />
        <div className="langs" role="group" aria-label="Language">
          {LOCALES.map((l) => (
            <a
              key={l}
              href={`/${l}${rest}`}
              aria-current={l === locale}
              hrefLang={l}
              lang={l}
              onClick={(e) => {
                e.preventDefault();
                window.location.href = `/${l}${rest}${window.location.search}`;
              }}
            >
              {l.toUpperCase()}
            </a>
          ))}
        </div>
        <Link
          className="btn sm ghost hdr-cta hdr-cab"
          href={`/${locale}/cabinet`}
          aria-current={isCur("/cabinet") || isCur("/login") ? "page" : undefined}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
          {t("nav_cabinet")}
        </Link>
        <Link className="btn sm accent hdr-cta" href={`/${locale}/apply`}>
          {t("nav_apply")}
        </Link>
        <button className="menu-btn" aria-label={t("menu")} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <i />
          <i />
          <i />
        </button>
      </div>
    </header>
  );
}

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getT, LOCALES, type Locale } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/dict";
import type { Area, Role } from "@/lib/staff";
import { logoutAdmin } from "@/actions/admin";
import { ConfirmHost, Toaster } from "./feedback";

type Item = { href: string; key: DictKey; area: Area; icon: keyof typeof ICONS; badge?: "apps" | "pay" };
const SECTIONS: { key: DictKey; items: Item[] }[] = [
  {
    key: "adm_sec_main",
    items: [
      { href: "", key: "ad_over", area: "overview", icon: "home" },
      { href: "/activity", key: "ad_act", area: "activity", icon: "pulse" },
      { href: "/applications", key: "ad_apps", area: "applications", icon: "inbox", badge: "apps" },
      { href: "/payments", key: "ad_pay", area: "payments", icon: "wallet", badge: "pay" },
      { href: "/students", key: "ad_students", area: "students", icon: "users" },
      { href: "/groups", key: "ad_groups", area: "groups", icon: "grid" },
    ],
  },
  {
    key: "adm_sec_study",
    items: [
      { href: "/courses", key: "ad_courses", area: "courses", icon: "book" },
      { href: "/tests", key: "ad_tests", area: "tests", icon: "clock" },
      { href: "/questions", key: "ad_bank", area: "questions", icon: "list" },
    ],
  },
  {
    key: "adm_sec_site",
    items: [
      { href: "/content", key: "ad_content", area: "content", icon: "image" },
      { href: "/staff", key: "ad_staff", area: "staff", icon: "badge" },
      { href: "/audit", key: "ad_audit", area: "audit", icon: "log" },
      { href: "/settings", key: "ad_set", area: "settings", icon: "gear" },
    ],
  },
];

const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  pulse: "M3 12h4l3-7 4 14 3-7h4",
  inbox: "M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 13h5l1 3h6l1-3h5",
  wallet: "M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l13-3v3M16 13h2",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 20c0-3-2-5-5-5",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  image: "M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
  badge: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
  log: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .3-1.3-1.3.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L6 7.3 4 7 3 10l2 1v2l-2 1 1 3 2-.3 1.3 1.3-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.3-1.3 2 .3 1-3-2-1z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-6 8-6s8 2 8 6",
  out: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
} as const;

export function Icon({ d, size = 18 }: { d: keyof typeof ICONS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[d]} />
    </svg>
  );
}

type Me = { name: string; email: string; role: Role };

export function AdminShell({
  locale, me, areas, counts, siteName, logoId, locked, children,
}: {
  locale: Locale;
  me: Me;
  areas: Area[];
  counts: { apps: number; pay: number };
  siteName: string;
  logoId: string | null;
  /** A temporary password must be changed first: no navigation. */
  locked: boolean;
  children: React.ReactNode;
}) {
  const t = getT(locale);
  const path = usePathname() || "";
  const base = `/${locale}/admin`;
  const rest = path.replace(/^\/(uz|en|ru)(?=\/|$)/, "");
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  // While the panel is open and visible, keep the session alive; if it has ended, reload to the sign-in page.
  useEffect(() => {
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/admin/ping", { method: "POST" }).then((r) => r.status === 401 && location.reload(), () => {});
    };
    ping();
    const id = setInterval(ping, 5 * 60_000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", ping);
    };
  }, []);
  useEffect(() => {
    document.body.classList.toggle("noscroll", open);
    return () => document.body.classList.remove("noscroll");
  }, [open]);
  const initials = me.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className={`ashell${open ? " open" : ""}`}>
      <aside className="aside" id="admin-side">
        <div className="aside-top">
          <Link className="abrand" href={locked ? `${base}/account` : base}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logoId ? <img src={`/api/assets/${logoId}`} alt="" width={28} height={28} /> : <span className="bm" />}
            <span>
              <b>{siteName}</b>
              <small>{t("adm_panel")}</small>
            </span>
          </Link>
          <button type="button" className="aside-x" aria-label={t("adm_menu_close")} onClick={() => setOpen(false)}>✕</button>
        </div>
        {!locked && (
          <nav className="side" aria-label="Admin">
            {SECTIONS.map((sec) => {
              const items = sec.items.filter((i) => areas.includes(i.area));
              if (!items.length) return null;
              return (
                <div className="nav-sec" key={sec.key}>
                  <div className="nav-h">{t(sec.key)}</div>
                  {items.map((i) => {
                    const full = base + i.href;
                    const cur = i.href === "" ? path === base : path === full || path.startsWith(full + "/");
                    const n = i.badge ? counts[i.badge] : 0;
                    return (
                      <Link key={i.key} href={full} aria-current={cur ? "page" : undefined}>
                        <Icon d={i.icon} />
                        <span className="nav-t">{t(i.key)}</span>
                        {n > 0 && <span className="nav-n">{n}</span>}
                      </Link>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        )}
        <div className="aside-foot">
          <Link href={`/${locale}`} target="_blank" rel="noopener">↗ {t("adm_to_site")}</Link>
        </div>
      </aside>
      <div className="aside-bg" onClick={() => setOpen(false)} aria-hidden />
      <div className="acol">
        <header className="atop">
          <button type="button" className="atop-menu" aria-label={t("adm_menu")} aria-expanded={open} aria-controls="admin-side" onClick={() => setOpen(true)}>
            <i /><i /><i />
          </button>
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
          <Link className="me" href={`${base}/account`} title={t("ad_account")}>
            <span className="me-av" aria-hidden>{initials}</span>
            <span className="me-txt">
              <b>{me.name}</b>
              <small>{me.email}</small>
            </span>
            <span className={`role-b r-${me.role}`}>{t(`role_${me.role}`)}</span>
          </Link>
          <form action={logoutAdmin}>
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className="btn sm ghost atop-out" title={t("logout")}>
              <Icon d="out" size={16} />
              <span>{t("logout")}</span>
            </button>
          </form>
        </header>
        <main className="amain">{children}</main>
      </div>
      <Toaster locale={locale} />
      <ConfirmHost locale={locale} />
    </div>
  );
}

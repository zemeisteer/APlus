"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";

const ICONS: Record<string, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  practice: <><path d="M4 19V5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" /><path d="M8 7h6M8 11h6" /></>,
  pay: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h3" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 13.6H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.7 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  out: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></>,
};
const Icon = ({ k }: { k: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[k]}</svg>
);

export function CabinetShell({ locale, name, phone, logout, children }: {
  locale: Locale; name: string; phone: string; logout: (fd: FormData) => Promise<void>; children: React.ReactNode;
}) {
  const t = getT(locale);
  const path = usePathname() || "";
  const base = `/${locale}/cabinet`;
  // A running test or its result uses the whole width.
  if (path.startsWith(`${base}/test/`)) return <>{children}</>;
  const items: [string, string, string][] = [
    ["", "home", t("cab_home")],
    ["/practice", "practice", t("pr_h")],
    ["/payments", "pay", t("pay_h")],
    ["/password", "settings", t("acc_settings")],
  ];
  const cur = (h: string) => (h === "" ? path === base : path === base + h || path.startsWith(base + h + "/"));
  const initials = name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return (
    <div className="wrap cab">
      <aside className="cab-side">
        <div className="cab-me">
          <span className="cab-av">{initials || "?"}</span>
          <span className="cab-me-t"><b>{name}</b><small className="mono">{phone}</small></span>
        </div>
        <nav aria-label={t("nav_cabinet")}>
          {items.map(([h, k, label]) => (
            <Link key={k} href={base + h} aria-current={cur(h) ? "page" : undefined}><Icon k={k} /><span>{label}</span></Link>
          ))}
          <form action={logout}>
            <input type="hidden" name="locale" value={locale} />
            <button type="submit"><Icon k="out" /><span>{t("logout")}</span></button>
          </form>
        </nav>
      </aside>
      <div className="cab-main">{children}</div>
    </div>
  );
}

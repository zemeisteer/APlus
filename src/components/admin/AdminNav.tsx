"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/dict";
import { logoutAdmin } from "@/actions/admin";

const TABS: [string, DictKey][] = [
  ["", "ad_over"],
  ["/activity", "ad_act"],
  ["/applications", "ad_apps"],
  ["/students", "ad_students"],
  ["/courses", "ad_courses"],
  ["/tests", "ad_tests"],
  ["/questions", "ad_bank"],
  ["/content", "ad_content"],
  ["/settings", "ad_set"],
];

export function AdminNav({ locale, newApps }: { locale: Locale; newApps: number }) {
  const t = getT(locale);
  const path = usePathname();
  const base = `/${locale}/admin`;
  return (
    <nav className="side" aria-label="Admin">
      {TABS.map(([href, key]) => {
        const full = base + href;
        const cur = href === "" ? path === base : path === full || path.startsWith(full + "/");
        return (
          <Link key={key} href={full} aria-current={cur ? "page" : undefined}>
            {t(key)}
            {href === "/applications" && newApps > 0 && <span className="chip warn" style={{ marginLeft: 6 }}>{newApps}</span>}
          </Link>
        );
      })}
      <form action={logoutAdmin} style={{ marginTop: 10 }}>
        <input type="hidden" name="locale" value={locale} />
        <button type="submit">{t("logout")}</button>
      </form>
    </nav>
  );
}

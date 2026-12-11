"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/dict";
import { logoutAdmin } from "@/actions/admin";

/** [path, label, visible to teachers] */
const TABS: [string, DictKey, boolean][] = [
  ["", "ad_over", false],
  ["/activity", "ad_act", true],
  ["/applications", "ad_apps", false],
  ["/payments", "ad_pay", false],
  ["/students", "ad_students", true],
  ["/groups", "ad_groups", true],
  ["/courses", "ad_courses", false],
  ["/tests", "ad_tests", false],
  ["/questions", "ad_bank", true],
  ["/content", "ad_content", false],
  ["/staff", "ad_staff", false],
  ["/audit", "ad_audit", false],
  ["/settings", "ad_set", false],
  ["/account", "ad_account", true],
];

export function AdminNav({ locale, newApps, toReview = 0, isAdmin, name }: { locale: Locale; newApps: number; toReview?: number; isAdmin: boolean; name: string }) {
  const t = getT(locale);
  const path = usePathname();
  const base = `/${locale}/admin`;
  return (
    <nav className="side" aria-label="Admin">
      <div className="muted" style={{ fontSize: 12, padding: "0 12px 8px" }}>{name}</div>
      {TABS.filter((x) => isAdmin || x[2]).map(([href, key]) => {
        const full = base + href;
        const cur = href === "" ? path === base : path === full || path.startsWith(full + "/");
        return (
          <Link key={key} href={full} aria-current={cur ? "page" : undefined}>
            {t(key)}
            {href === "/applications" && newApps > 0 && <span className="chip warn" style={{ marginLeft: 6 }}>{newApps}</span>}
            {href === "/payments" && toReview > 0 && <span className="chip warn" style={{ marginLeft: 6 }}>{toReview}</span>}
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

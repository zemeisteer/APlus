import Link from "next/link";
import { getT, type Locale } from "@/lib/i18n";

/** Export (CSV / Excel) and Import buttons for the lists that support them. */
export function IoButtons({ kind, locale, query = "", importable = true }: { kind: "students" | "applications" | "payments"; locale: Locale; query?: string; importable?: boolean }) {
  const t = getT(locale);
  const base = `/${locale}/admin/${kind}`;
  const q = query ? `&${query}` : "";
  return (
    <>
      <details className="menu">
        <summary className="btn sm ghost">{t("io_export")} ▾</summary>
        <div className="menu-list">
          <a href={`${base}/export?format=csv${q}`} download>{t("io_csv")}</a>
          <a href={`${base}/export?format=xlsx${q}`} download>{t("io_xlsx")}</a>
        </div>
      </details>
      {importable && <Link className="btn sm ghost" href={`${base}/import`}>{t("io_import")}</Link>}
    </>
  );
}

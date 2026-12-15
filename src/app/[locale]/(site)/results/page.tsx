import Link from "next/link";
import { publicResults } from "@/lib/public-data";
import { resolveLocale } from "@/lib/locale";
import { getT, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("res_h") };
}

const F = [0, 1400, 1500];

export default async function Results({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ min?: string; year?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const sp = await searchParams;
  const min = F.includes(Number(sp.min)) ? Number(sp.min) : 0;
  const all = await publicResults(0);
  const years = [...new Set(all.map((r) => r.year))].sort((a, b) => b - a);
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : null;
  const inYear = year ? all.filter((r) => r.year === year) : all;
  const rows = inYear.filter((r) => r.total >= min);
  const href = (m: number, y: number | null) => {
    const q = new URLSearchParams();
    if (m) q.set("min", String(m));
    if (y) q.set("year", String(y));
    const s = q.toString();
    return `/${locale}/results${s ? `?${s}` : ""}`;
  };
  const avg = inYear.length ? Math.round(inYear.reduce((n, r) => n + r.total, 0) / inYear.length / 10) * 10 : 0;
  const top = inYear.length ? Math.max(...inYear.map((r) => r.total)) : 0;
  const n1500 = inYear.filter((r) => r.total >= 1500).length;
  return (
    <div className="wrap">
      <div className="page-head">
        <h2>{t("res_h")}</h2>
        <p>{t("res_lead")}</p>
      </div>
      <div className="res-layout">
        <div>
          <div className="filters res-filters">
            <div className="row" role="group" aria-label={t("hm_years")}>
              <Link className="fchip" href={href(min, null)} aria-current={year === null} scroll={false}>{t("res_all_years")}</Link>
              {years.map((y) => (
                <Link key={y} className="fchip" href={href(min, y)} aria-current={year === y} scroll={false}>{y}</Link>
              ))}
            </div>
            <div className="row">
              {F.map((f) => (
                <Link key={f} className="fchip" href={href(f, year)} aria-current={min === f} scroll={false}>
                  {f ? `${f}+` : t("res_all")}
                </Link>
              ))}
            </div>
          </div>
          <div className="rlist" style={{ marginBottom: 70 }}>
            {rows.map((r) => (
              <div className={`rrow${r.certId ? " has-cert" : ""}`} key={r.id}>
                <div>
                  <div className="nm">{r.name}</div>
                  <small>{r.year} · {t("res_rw")} {r.rw} · {t("res_m")} {r.math}</small>
                  {r.note && <small className="rnote">{r.note}</small>}
                </div>
                <div className="track"><i className={r.total >= 1500 ? "y" : ""} style={{ width: `${((r.total / 1600) * 100).toFixed(1)}%` }} /></div>
                <div className="score">{r.total}</div>
                {r.certId && (
                  <a className="cert-link" href={`/api/assets/${r.certId}`} target="_blank" rel="noopener" title={t("res_view_cert")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/assets/${r.certId}`} alt={`${t("res_view_cert")}: ${r.name}`} width={72} height={54} loading="lazy" />
                    <span>✓ {t("res_verified")}</span>
                  </a>
                )}
              </div>
            ))}
            {rows.length === 0 && <div className="empty">{t("empty")}</div>}
          </div>
        </div>
        <aside className="res-side">
          <div className="res-stat hot"><b>{avg || "—"}</b><span>{t("res_stats_avg")}{year ? ` · ${year}` : ""}</span></div>
          <div className="res-stat"><b>{top || "—"}</b><span>{t("res_stats_best")}</span></div>
          <div className="res-stat"><b>{n1500}</b><span>{t("res_stats_1500")}</span></div>
          <div className="res-stat"><b>{inYear.length}</b><span>{t("res_stats_n")}</span></div>
          <Link className="btn accent" href={`/${locale}/apply`}>{t("nav_apply")}</Link>
        </aside>
      </div>
    </div>
  );
}

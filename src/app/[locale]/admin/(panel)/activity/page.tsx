import Link from "next/link";
import { resolveLocale } from "@/lib/locale";
import { formatPhone } from "@/lib/phone";
import { matchesQuery, studentRows } from "@/lib/admin-stats";
import { loadCenterMap } from "@/lib/activity-db";
import { Heatmap, Strip } from "@/components/Heatmap";
import { SttChip, agoText } from "../StatusChip";

const FILTERS = ["all", "active", "slip", "off"] as const;

export default async function Activity({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ f?: string; q?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const sp = await searchParams;
  const f = (FILTERS as readonly string[]).includes(sp.f ?? "") ? sp.f! : "all";
  const q = (sp.q ?? "").trim().toLowerCase();
  const [rows, center] = await Promise.all([studentRows(), loadCenterMap(300)]);
  const kToday = rows.filter((r) => r.ago === 0).length;
  const kWeek = rows.filter((r) => r.ago !== null && r.ago <= 6).length;
  const kRisk = rows.filter((r) => r.status !== "active").length;
  const kQ = rows.reduce((n, r) => n + r.q7, 0);
  const list = rows
    .filter((r) => (f === "all" || r.status === f) && matchesQuery(q, r.name, r.phone))
    .sort((a, b) => (a.ago ?? 999) - (b.ago ?? 999));
  const href = (ff: string) => `/${locale}/admin/activity?f=${ff}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  return (
    <>
      <div className="ahead"><h2>{t("ad_act")}</h2></div>
      <div className="kpis">
        <div className="kpi"><b>{kToday}</b><span>{t("act_today")}</span></div>
        <div className="kpi"><b>{kWeek}</b><span>{t("act_week")}</span></div>
        <div className={`kpi${kRisk ? " hot" : ""}`}><b>{kRisk}</b><span>{t("act_risk")}</span></div>
        <div className="kpi"><b>{kQ}</b><span>{t("act_qweek")}</span></div>
      </div>
      <section className="panel" style={{ marginBottom: 22 }}>
        <div className="ahead" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>{t("act_class")}</h3>
          <span className="muted" style={{ fontSize: 13 }}>{t("act_hint")}</span>
        </div>
        <Heatmap map={center} weeks={40} locale={locale} />
      </section>
      <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>{t("stt_rule")}</p>
      <div className="toolbar">
        {FILTERS.map((x) => (
          <Link key={x} className="fchip" href={href(x)} aria-current={f === x} scroll={false}>{x === "all" ? t("res_all") : t(`stt_${x}`)}</Link>
        ))}
        <form style={{ marginLeft: "auto" }} className="row">
          <input type="hidden" name="f" value={f} />
          <input type="search" name="q" placeholder={t("search")} defaultValue={sp.q ?? ""} aria-label={t("search")} />
        </form>
      </div>
      <div className="tbl-wrap">
        <table className="tight">
          <thead>
            <tr>
              <th>{t("col_name")}</th><th>{t("col_status")}</th><th>{t("col_last")}</th><th className="num">{t("col_streak")}</th>
              <th className="num">{t("col_a30")}</th><th className="num">{t("col_q30")}</th><th>{t("col_28")}</th><th>{t("col_trend")}</th><th />
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td><b>{r.name}</b><div className="muted mono" style={{ fontSize: 12 }}>{formatPhone(r.phone)}</div></td>
                <td><SttChip s={r.status} locale={locale} /></td>
                <td style={{ whiteSpace: "nowrap" }}>{agoText(r.ago, locale)}</td>
                <td className="num">{r.streak}</td>
                <td className="num">{r.r30.days}</td>
                <td className="num">{r.r30.q}</td>
                <td><Strip map={r.map} locale={locale} /></td>
                <td>{r.trend === null ? "–" : <span className={r.trend >= 0 ? "up" : "dn"}>{r.trend >= 0 ? "▲ +" : "▼ "}{r.trend}</span>}</td>
                <td><Link className="btn sm ghost" href={`/${locale}/admin/students/${r.id}`}>{t("open")}</Link></td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={9} className="empty">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

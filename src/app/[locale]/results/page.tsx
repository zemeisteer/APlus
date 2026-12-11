import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { getT, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("res_h") };
}

const F = [0, 1400, 1500];

export default async function Results({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ min?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const min = F.includes(Number((await searchParams).min)) ? Number((await searchParams).min) : 0;
  const rows = await db.showcaseResult.findMany({ where: { total: { gte: min } }, orderBy: { total: "desc" } });
  return (
    <div className="wrap">
      <div className="page-head">
        <h2>{t("res_h")}</h2>
        <p>{t("res_lead")}</p>
      </div>
      <div className="filters">
        {F.map((f) => (
          <Link key={f} className="fchip" href={`/${locale}/results${f ? `?min=${f}` : ""}`} aria-current={min === f} scroll={false}>
            {f ? `${f}+` : t("res_all")}
          </Link>
        ))}
      </div>
      <div className="rlist" style={{ marginBottom: 70 }}>
        {rows.map((r) => (
          <div className="rrow" key={r.id}>
            <div>
              <div className="nm">{r.name}</div>
              <small>{r.year} · {t("res_rw")} {r.rw} · {t("res_m")} {r.math}</small>
            </div>
            <div className="track"><i className={r.total >= 1500 ? "y" : ""} style={{ width: `${((r.total / 1600) * 100).toFixed(1)}%` }} /></div>
            <div className="score">{r.total}</div>
          </div>
        ))}
        {rows.length === 0 && <div className="empty">{t("empty")}</div>}
      </div>
    </div>
  );
}

import { dayNames, fdate, getT, monthShort, type Locale } from "@/lib/i18n";
import { heatDays, level, yearDays, type DayMap } from "@/lib/activity";
import { ScrollEnd } from "./ScrollEnd";
import { addDays, dayKey, keyToDate } from "@/lib/dates";

/** GitHub-style activity calendar. `max` scales colours (default 40 questions/day for one student). */
export function Heatmap({ map, weeks: w0, locale, max, small, year }: { map: DayMap; weeks: number; locale: Locale; max?: number; small?: boolean; year?: number }) {
  const t = getT(locale);
  const days = year ? yearDays(year) : heatDays(w0);
  const weeks = days.length / 7;
  const vals = days.map((k) => (k ? map.get(k)?.q ?? 0 : null));
  const mx = max ?? Math.max(1, ...vals.map((v) => v ?? 0));
  const months: string[] = [];
  let lastM = -1;
  for (let w = 0; w < weeks; w++) {
    const k0 = days.slice(w * 7, w * 7 + 7).find(Boolean) ?? (year ? `${year}-12-31` : dayKey());
    const d = keyToDate(k0);
    const m = d.getUTCMonth();
    months.push(m !== lastM ? monthShort(d, locale) : "");
    lastM = m;
  }
  if (months[0] && (months[1] || months[2])) months[0] = "";
  const D = dayNames(locale);
  const dl = [D[1], "", D[3], "", D[5], "", ""];
  return (
    <>
      <div className={`hm${small ? " sm" : ""}`} style={{ "--wk": weeks } as React.CSSProperties}>
        <div className="hm-days">{dl.map((x, i) => <span key={i}>{x}</span>)}</div>
        <div className="hm-scroll">
          <div className="hm-in">
            <div className="hm-months">{months.map((x, i) => <span key={i}>{x}</span>)}</div>
            <div className="heat">
              {days.map((k, i) => {
                if (!k) return <i key={i} className="hc x" />;
                const v = vals[i] ?? 0;
                const label = fdate(k + "T12:00:00Z", locale);
                const tip = v > 0 ? t("hm_tip", label, v) : t("hm_none", label);
                return <i key={i} className={`hc l${level(v, mx)}`} title={tip} />;
              })}
            </div>
          </div>
        </div>
      </div>
      <div className="hm-legend">
        <span>{t("hm_less")}</span>
        <i className="hc" />
        <i className="hc l1" />
        <i className="hc l2" />
        <i className="hc l3" />
        <i className="hc l4" />
        <span>{t("hm_more")}</span>
      </div>
      <ScrollEnd />
    </>
  );
}

/** "Last 12 months" plus one link per year with activity. */
export function YearChips({ years, cur, href, locale }: { years: number[]; cur: number | null; href: (y: number | null) => string; locale: Locale }) {
  const t = getT(locale);
  if (!years.length) return null;
  return (
    <div className="hm-years" role="group" aria-label={t("hm_years")}>
      <a className="fchip" href={href(null)} aria-current={cur === null}>{t("hm_last12")}</a>
      {years.map((y) => <a key={y} className="fchip" href={href(y)} aria-current={cur === y}>{y}</a>)}
    </div>
  );
}

export function Strip({ map, locale }: { map: DayMap; locale: Locale }) {
  const today = dayKey();
  const cells = [];
  for (let i = 27; i >= 0; i--) {
    const k = addDays(today, -i);
    const q = map.get(k)?.q ?? 0;
    cells.push(<i key={k} className={`hc l${level(q, 40)}`} title={`${fdate(k + "T12:00:00Z", locale)}: ${q}`} />);
  }
  return <div className="strip">{cells}</div>;
}

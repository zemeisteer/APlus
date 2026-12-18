import Link from "next/link";
import { db } from "@/lib/db";
import { planModules } from "@/lib/modular";
import { requireStudent } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { fdate, getT, isLocale, L } from "@/lib/i18n";
import { DAILY_GOAL, dayData, streakOf, sumRange } from "@/lib/activity";
import { activityYears, daysFor, loadDayMap, sectionAccuracy } from "@/lib/activity-db";
import { dayKey } from "@/lib/dates";
import { finalizeExpired, testPool, testQuestionIds } from "@/lib/tests";
import { Heatmap, YearChips } from "@/components/Heatmap";
import { SectionChart, TotalChart } from "@/components/Chart";
import { Bars } from "@/components/cards";
import { setTarget } from "@/actions/student";
import { startTest } from "@/actions/test";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("nav_cabinet") };
}

export default async function Cabinet({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ err?: string; year?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const s = await requireStudent(locale);
  await finalizeExpired(s.id);
  const sp = await searchParams;
  const years = await activityYears([s.id]);
  const year = years.includes(Number(sp.year)) ? Number(sp.year) : null;
  const [map, acc, attempts, tests, open] = await Promise.all([
    loadDayMap(s.id, daysFor(year)),
    sectionAccuracy(s.id),
    db.attempt.findMany({ where: { studentId: s.id, status: "SUBMITTED" }, orderBy: { submittedAt: "asc" }, include: { test: true } }),
    db.test.findMany({ where: { published: true }, orderBy: { sortOrder: "asc" } }),
    db.attempt.findMany({ where: { studentId: s.id, status: "IN_PROGRESS" }, select: { id: true, testId: true } }),
  ]);
  // One question-pool read per test gives both its size and its minutes.
  const sizes = await Promise.all(
    tests.map(async (x) => {
      if (!x.modular) return { count: (await testQuestionIds(x)).length, minutes: x.minutes };
      const plan = planModules(x, await testPool(x));
      return { count: plan.reduce((n, m) => n + m.size, 0), minutes: plan.reduce((n, m) => n + m.minutes, 0) };
    }),
  );
  const counts = sizes.map((z) => z.count);
  const mins = sizes.map((z) => z.minutes);
  const totals = attempts.map((a) => a.total);
  const best = totals.length ? Math.max(...totals) : 0;
  const last = totals.at(-1) ?? 0;
  const st = streakOf(map);
  const r30 = sumRange(map, 30);
  const r365 = sumRange(map, 365);
  const today = dayData(map, dayKey()).q;
  const goalPct = Math.min(100, Math.round((today / DAILY_GOAL) * 100));
  const tp = Math.min(100, Math.round((best / s.targetScore) * 100));
  const err = sp.err;
  return (
    <div className="wrap">
      <div className="page-head">
        <div className="ahead" style={{ margin: 0 }}>
          <h2>{t("hello", s.name)}</h2>
        </div>
      </div>
      {s.mustChangePassword && (
        <div className="note" style={{ marginTop: 14 }}>
          {t("pw_must")} <Link href={`/${locale}/cabinet/password`}>{t("pw_change_h")} →</Link>
        </div>
      )}
      {!s.mustChangePassword && !s.emailVerifiedAt && (
        <div className="note" style={{ marginTop: 14 }}>
          {t("em_nudge")} <Link href={`/${locale}/cabinet/password`}>{t("em_add")} →</Link>
        </div>
      )}
      {err === "noq" && <div className="note" style={{ marginTop: 14 }}>{t("no_q")}</div>}
      <div className="kpis" style={{ marginTop: 22 }}>
        <div className="kpi hot"><b>{st.cur}</b><span>{t("kpi_streak")}</span><small>{t("kpi_longest", st.best)}</small></div>
        <div className="kpi"><b>{r30.days}</b><span>{t("kpi_a30")}</span></div>
        <div className="kpi"><b>{r365.q}</b><span>{t("kpi_qs")}</span></div>
        <div className="kpi"><b>{r365.q ? Math.round((r365.c / r365.q) * 100) + "%" : "–"}</b><span>{t("kpi_acc")}</span></div>
        <div className="kpi"><b>{(r30.s / 3600).toFixed(1)} {t("unit_h")}</b><span>{t("kpi_time")}</span></div>
      </div>
      <section className="panel" style={{ marginBottom: 22 }}>
        <div className="ahead" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>{t("act_h")}</h3>
          <span className="muted" style={{ fontSize: 14 }}>{t("act_sub", r365.q, r365.days)}</span>
        </div>
        <YearChips years={years} cur={year} href={(y) => `/${locale}/cabinet${y ? `?year=${y}` : ""}`} locale={locale} />
        <Heatmap map={map} weeks={53} year={year ?? undefined} locale={locale} max={40} />
      </section>
      <div className="dash" style={{ marginTop: 0 }}>
        <div className="stack">
          <section className="panel">
            <div className="ahead" style={{ marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{t("goal_h")}</h3>
              <Link className="btn sm accent" href={`/${locale}/cabinet/practice`}>{t("pr_start")}</Link>
            </div>
            <div className="track"><i className="y" style={{ width: `${goalPct}%` }} /></div>
            <p className="muted" style={{ marginTop: 8, fontSize: 14 }}>{today >= DAILY_GOAL ? t("goal_done") : t("goal_txt", today, DAILY_GOAL)}</p>
          </section>
          <section className="panel">
            <h3>{t("tests_h")}</h3>
            {tests.map((x, i) => {
              const going = open.find((o) => o.testId === x.id);
              return (
                <div className="testrow" key={x.id}>
                  <div>
                    <b>{L(x.title, locale)}</b>
                    <div className="muted" style={{ fontSize: 14 }}>{t("tq", counts[i])} · {t("tmin", mins[i])}{x.modular && <> · {t("t_modular_short")}</>}</div>
                  </div>
                  {going ? (
                    <Link className="btn accent" href={`/${locale}/cabinet/test/${going.id}`}>{t("resume")}</Link>
                  ) : (
                    <form action={startTest}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="testId" value={x.id} />
                      <button className="btn" disabled={!counts[i]}>{t("start")}</button>
                    </form>
                  )}
                </div>
              );
            })}
            {tests.length === 0 && <div className="empty">{t("nopub")}</div>}
          </section>
          <section className="panel">
            <h3>{t("hist_h")}</h3>
            {attempts.length ? (
              <div className="tbl-wrap">
                <table>
                  <thead>
                    <tr><th>{t("col_date")}</th><th>{t("col_test")}</th><th className="num">{t("col_score")}</th><th>{t("col_review")}</th></tr>
                  </thead>
                  <tbody>
                    {attempts.slice().reverse().map((a) => (
                      <tr key={a.id}>
                        <td>{fdate(a.submittedAt ?? a.startedAt, locale)}</td>
                        <td>{L(a.test.title, locale)}</td>
                        <td className="num mono"><b>{a.total}</b></td>
                        <td><Link className="btn sm ghost" href={`/${locale}/cabinet/test/${a.id}`}>{t("review")}</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">{t("hist_none")}</div>
            )}
          </section>
        </div>
        <div className="stack">
          <section className="panel">
            <h3>{t("target_h")}</h3>
            <form action={setTarget} className="row">
              <input type="hidden" name="locale" value={locale} />
              <input type="number" name="target" min={400} max={1600} step={10} defaultValue={s.targetScore} style={{ width: 120 }} aria-label={t("target_h")} />
              <button className="btn sm" type="submit">{t("save")}</button>
            </form>
            <div className="track" style={{ marginTop: 14 }}><i style={{ width: `${tp}%` }} /></div>
            <p className="muted" style={{ marginTop: 8, fontSize: 14 }}>{t("target_prog", tp)}</p>
          </section>
          <section className="panel">
            <h3>{t("ch_total")}</h3>
            {totals.length > 1 ? <TotalChart totals={totals} label={t("prog_h")} /> : <p className="muted">{t("prog_need")}</p>}
            <div className="mini">
              <div><b>{best || "–"}</b><span>{t("best")}</span></div>
              <div><b>{last || "–"}</b><span>{t("lastsc")}</span></div>
              <div><b>{attempts.length}</b><span>{t("attempts")}</span></div>
            </div>
          </section>
          <section className="panel">
            <h3>{t("ch_sections")}</h3>
            {attempts.length > 1 ? (
              <>
                <SectionChart rw={attempts.map((a) => a.rwScore || 200)} math={attempts.map((a) => a.mathScore || 200)} label={t("ch_sections")} />
                <div className="legend" style={{ display: "flex", gap: 16, marginTop: 6 }}>
                  <span><i className="a" />{t("sec_rw")}</span>
                  <span><i className="f" />{t("sec_math")}</span>
                </div>
              </>
            ) : (
              <p className="muted">{t("prog_need")}</p>
            )}
            <h3 style={{ marginTop: 20 }}>{t("sec_acc_h")}</h3>
            <Bars items={[[t("sec_rw"), acc.rw], [t("sec_math"), acc.math]]} max={100} suffix="%" />
          </section>
        </div>
      </div>
    </div>
  );
}

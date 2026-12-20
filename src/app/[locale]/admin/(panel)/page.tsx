import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { can } from "@/lib/staff";
import { resolveLocale } from "@/lib/locale";
import { fdate, L, money } from "@/lib/i18n";
import { studentRows } from "@/lib/admin-stats";
import { Bars } from "@/components/cards";
import { AppChip, SttChip, agoText } from "./StatusChip";

export default async function Overview({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ pw?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireAdmin(locale);
  if (!can(me, "overview")) redirect(`/${locale}/admin/activity`);
  const pwChanged = (await searchParams).pw === "1";
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [toReview, monthPaid] = await Promise.all([
    db.payment.count({ where: { status: "REVIEW" } }),
    db.payment.aggregate({ where: { status: "PAID", paidAt: { gte: monthStart } }, _sum: { amount: true } }),
  ]);
  const [apps, newCount, appCount, stuCount, attempts, byCourse, courses, rows] = await Promise.all([
    db.application.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { course: true } }),
    db.application.count({ where: { status: "NEW" } }),
    db.application.count(),
    db.student.count({ where: { deletedAt: null } }),
    db.attempt.findMany({ where: { status: "SUBMITTED" }, select: { total: true } }),
    db.application.groupBy({ by: ["courseId"], _count: { _all: true } }),
    db.course.findMany({ select: { id: true, name: true } }),
    studentRows(),
  ]);
  const totals = attempts.map((a) => a.total);
  const avg = totals.length ? Math.round(totals.reduce((x, y) => x + y, 0) / totals.length) : "–";
  const cname = (id: string | null) => {
    const c = courses.find((x) => x.id === id);
    return c ? L(c.name, locale) : t("c_unsure");
  };
  const cItems: [string, number][] = byCourse.map((r) => [cname(r.courseId), r._count._all]);
  const B: [string, number][] = ([["<800", 0, 799], ["800–999", 800, 999], ["1000–1199", 1000, 1199], ["1200–1399", 1200, 1399], ["1400+", 1400, 2000]] as const).map(
    ([l, a, b]) => [l, totals.filter((v) => v >= a && v <= b).length],
  );
  const attn = rows.filter((r) => r.status !== "active").sort((a, b) => (a.ago ?? 999) - (b.ago ?? 999)).slice(0, 5);
  return (
    <>
      <div className="ahead"><h2>{t("ad_over")}</h2></div>
      {pwChanged && <div className="note ok">{t("pw_changed")}</div>}
      <div className="kpis kpis-over">
        <div className="kpi hot"><b>{newCount}</b><span>{t("kpi_new")}</span></div>
        <div className="kpi"><b>{appCount}</b><span>{t("kpi_apps")}</span></div>
        <div className="kpi"><b>{stuCount}</b><span>{t("kpi_stu")}</span></div>
        <div className="kpi"><b>{totals.length}</b><span>{t("kpi_att")}</span></div>
        <div className="kpi"><b>{avg}</b><span>{t("kpi_avg")}</span></div>
        <Link className={`kpi kpi-link${toReview ? " hot" : ""}`} href={`/${locale}/admin/payments?s=REVIEW`}><b>{toReview}</b><span>{t("pay_review_q")}</span></Link>
        <Link className="kpi kpi-link kpi-wide" href={`/${locale}/admin/payments?s=PAID`}><b>{money(monthPaid._sum.amount ?? 0, locale).replace(` ${t("cur")}`, "")}</b><span>{t("pay_month_sum")}</span></Link>
      </div>
      <div className="two">
        <section className="panel">
          <h3>{t("ch_course")}</h3>
          {cItems.length ? <Bars items={cItems} max={Math.max(1, ...cItems.map((i) => i[1]))} /> : <div className="empty">{t("empty")}</div>}
        </section>
        <section className="panel">
          <h3>{t("ch_score")}</h3>
          <Bars items={B} max={Math.max(1, ...B.map((b) => b[1]))} cls="y" />
        </section>
      </div>
      <section className="panel">
        <div className="ahead" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>{t("recent")}</h3>
          <Link className="btn ghost sm" href={`/${locale}/admin/applications`}>{t("see_all")}</Link>
        </div>
        {apps.length ? (
          <div className="tbl-wrap">
            <table>
              <tbody>
                {apps.map((a) => (
                  <tr key={a.id}>
                    <td className="mono">{a.ref}</td>
                    <td><b>{a.name}</b></td>
                    <td>{a.course ? L(a.course.name, locale) : t("c_unsure")}</td>
                    <td>{fdate(a.createdAt, locale)}</td>
                    <td><AppChip s={a.status} locale={locale} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">{t("empty")}</div>
        )}
      </section>
      <section className="panel" style={{ marginTop: 22 }}>
        <h3>{t("attn_h")}</h3>
        {attn.length ? (
          <div className="tbl-wrap">
            <table>
              <tbody>
                {attn.map((s) => (
                  <tr key={s.id}>
                    <td><b>{s.name}</b></td>
                    <td><SttChip s={s.status} locale={locale} /></td>
                    <td>{agoText(s.ago, locale)}</td>
                    <td><Link className="btn sm ghost" href={`/${locale}/admin/students/${s.id}`}>{t("open")}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">{t("attn_none")}</div>
        )}
      </section>
    </>
  );
}

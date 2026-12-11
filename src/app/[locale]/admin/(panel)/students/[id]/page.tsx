import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { canSeeStudent, isAdminRole } from "@/lib/staff";
import { fdate, L, money } from "@/lib/i18n";
import { PayChip } from "@/components/pay/PayChip";
import { formatPhone } from "@/lib/phone";
import { lastAgo, statusFromAgo, streakOf, sumRange } from "@/lib/activity";
import { loadDayMap, sectionAccuracy } from "@/lib/activity-db";
import { Heatmap } from "@/components/Heatmap";
import { TotalChart } from "@/components/Chart";
import { Bars } from "@/components/cards";
import { ArmButton, ResetPasswordButton } from "@/components/admin/controls";
import { deleteStudent, setStudentGroup } from "@/actions/admin";
import { AppChip, SttChip, agoText } from "../../StatusChip";

export default async function StudentDetail({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const { id } = await params;
  const me = await requireAdmin(locale);
  if (!(await canSeeStudent(me, id))) notFound();
  const isAdmin = isAdminRole(me);
  const s = await db.student.findUnique({ where: { id }, include: { group: true, applications: { orderBy: { createdAt: "desc" }, include: { course: true } } } });
  if (!s) notFound();
  const groups = isAdmin ? await db.group.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : [];
  const payments = isAdmin ? await db.payment.findMany({ where: { studentId: id }, orderBy: { createdAt: "desc" }, take: 50 }) : [];
  const [map, acc, att] = await Promise.all([
    loadDayMap(id, 400),
    sectionAccuracy(id),
    db.attempt.findMany({ where: { studentId: id, status: "SUBMITTED" }, orderBy: { submittedAt: "asc" }, include: { test: true } }),
  ]);
  const st = streakOf(map);
  const r30 = sumRange(map, 30);
  const ago = lastAgo(map);
  const tot = att.map((a) => a.total);
  return (
    <>
      <div className="ahead" style={{ marginBottom: 8 }}>
        <h2>{s.name}</h2>
        <div className="row">
          <ResetPasswordButton id={s.id} locale={locale} />
          {isAdmin && <ArmButton action={deleteStudent.bind(null, s.id, locale)} label={t("del")} locale={locale} cls="btn sm ghost" />}
          <Link className="btn sm ghost" href={`/${locale}/admin/students`}>{t("back")}</Link>
        </div>
      </div>
      <div className="chips" style={{ marginBottom: 16 }}>
        <SttChip s={statusFromAgo(ago)} locale={locale} />
        <span className="chip">{t("col_last")}: {agoText(ago, locale)}</span>
        <span className="chip">{formatPhone(s.phone)}</span>
        <span className="chip">{t("joined")}: {fdate(s.createdAt, locale)}</span>
        <span className="chip">{t("target_h")}: {s.targetScore}</span>
        {!isAdmin && s.group && <span className="chip">{t("ad_groups")}: {s.group.name}</span>}
      </div>
      {isAdmin && (
        <form action={setStudentGroup} className="toolbar" style={{ marginBottom: 16 }}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="studentId" value={s.id} />
          <label htmlFor="stu-grp" className="lbl" style={{ margin: 0 }}>{t("ad_groups")}</label>
          <select id="stu-grp" name="groupId" defaultValue={s.groupId ?? ""}>
            <option value="">{t("grp_none")}</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <button className="btn sm ghost" type="submit">{t("save")}</button>
        </form>
      )}
      <div className="mini" style={{ gridTemplateColumns: "repeat(4,1fr)", margin: "0 0 22px" }}>
        <div><b>{st.cur}</b><span>{t("kpi_streak")}</span></div>
        <div><b>{r30.days}</b><span>{t("kpi_a30")}</span></div>
        <div><b>{r30.q}</b><span>{t("col_q30")}</span></div>
        <div><b>{tot.length ? Math.max(...tot) : "–"}</b><span>{t("best_sc")}</span></div>
      </div>
      <section className="panel" style={{ marginBottom: 22 }}>
        <h3>{t("act_h")}</h3>
        <Heatmap map={map} weeks={40} locale={locale} max={40} />
      </section>
      <div className="two">
        <section className="panel">
          <h3>{t("ch_total")}</h3>
          {tot.length > 1 ? <TotalChart totals={tot} label={t("prog_h")} /> : <p className="muted">{t("prog_need")}</p>}
        </section>
        <section className="panel">
          <h3>{t("sec_acc_h")}</h3>
          <Bars items={[[t("sec_rw"), acc.rw], [t("sec_math"), acc.math]]} max={100} suffix="%" />
        </section>
      </div>
      <section className="panel" style={{ marginBottom: 22 }}>
        <h3>{t("hist_h")}</h3>
        {att.length ? (
          <div className="tbl-wrap">
            <table>
              <thead><tr><th>{t("col_date")}</th><th>{t("col_test")}</th><th className="num">R&amp;W</th><th className="num">Math</th><th className="num">{t("col_score")}</th></tr></thead>
              <tbody>
                {att.slice().reverse().map((a) => (
                  <tr key={a.id}>
                    <td>{fdate(a.submittedAt ?? a.startedAt, locale)}</td>
                    <td>{L(a.test.title, locale)}</td>
                    <td className="num mono">{a.rwScore || "–"}</td>
                    <td className="num mono">{a.mathScore || "–"}</td>
                    <td className="num mono"><b>{a.total}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">{t("hist_none")}</p>
        )}
      </section>
      {isAdmin && (
        <section className="panel" style={{ marginBottom: 22 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h3 style={{ margin: 0 }}>{t("ad_pay")}</h3>
            <Link className="btn sm ghost" href={`/${locale}/admin/payments?q=${encodeURIComponent(s.phone)}`}>{t("open")}</Link>
          </div>
          {payments.length ? (
            <div className="tbl-wrap" style={{ marginTop: 12 }}>
              <table className="tight">
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.number}</td>
                      <td>{fdate(p.paidAt ?? p.createdAt, locale)}</td>
                      <td className="mono">{money(p.amount, locale)}</td>
                      <td>{t(`m_${p.method}`).split(" (")[0]}</td>
                      <td><PayChip s={p.status} locale={locale} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">{t("pay_list_none")}</p>
          )}
        </section>
      )}
      {isAdmin && s.applications.length > 0 && (
        <section className="panel">
          <h3>{t("ad_apps")}</h3>
          <div className="tbl-wrap">
            <table>
              <tbody>
                {s.applications.map((a) => (
                  <tr key={a.id}>
                    <td className="mono">{a.ref}</td>
                    <td>{fdate(a.createdAt, locale)}</td>
                    <td>{a.course ? L(a.course.name, locale) : t("c_unsure")}</td>
                    <td><AppChip s={a.status} locale={locale} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

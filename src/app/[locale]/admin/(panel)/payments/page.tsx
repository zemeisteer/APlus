import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { fdate, L, money } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { matchesQuery } from "@/lib/admin-stats";
import { approvePayment } from "@/actions/payments";
import { ArmButton } from "@/components/admin/controls";
import { CashForm, RejectForm } from "@/components/pay/PayForms";
import { PayChip } from "@/components/pay/PayChip";

const STAT = ["REVIEW", "PENDING", "PAID", "REJECTED", "CANCELLED", "REFUNDED"] as const;
const METH = ["CARD", "CLICK", "PAYME", "CASH"] as const;

export default async function Payments({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; s?: string; m?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireArea(locale, "payments");
  const sp = await searchParams;
  const status = (STAT as readonly string[]).includes(sp.s ?? "") ? (sp.s as (typeof STAT)[number]) : undefined;
  const method = (METH as readonly string[]).includes(sp.m ?? "") ? (sp.m as (typeof METH)[number]) : undefined;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [all, toReview, monthSum, students, courses] = await Promise.all([
    db.payment.findMany({
      where: { ...(status ? { status } : {}), ...(method ? { method } : {}) },
      orderBy: [{ updatedAt: "desc" }],
      take: 300,
      include: { student: { select: { id: true, name: true, phone: true } } },
    }),
    db.payment.count({ where: { status: "REVIEW" } }),
    db.payment.aggregate({ where: { status: "PAID", paidAt: { gte: monthStart } }, _sum: { amount: true }, _count: true }),
    db.student.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, phone: true } }),
    db.course.findMany({ orderBy: { sortOrder: "asc" } }),
  ]);
  const qs = new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(status ? { s: status } : {}), ...(method ? { m: method } : {}) }).toString();
  const cname = new Map(courses.map((c) => [c.id, L(c.name, locale)]));
  const rows = all.filter((p) => matchesQuery(sp.q ?? "", p.student.name, p.student.phone, String(p.number)));
  // Waiting receipts first, then everything else newest first.
  rows.sort((a, b) => Number(b.status === "REVIEW") - Number(a.status === "REVIEW"));
  return (
    <>
      <div className="ahead">
        <h2>{t("ad_pay")}</h2>
        <a className="btn ghost sm" href={`/${locale}/admin/payments/export${qs ? "?" + qs : ""}`}>{t("export_csv")}</a>
      </div>
      <div className="kpis">
        <div className={`kpi${toReview ? " hot" : ""}`}><b>{toReview}</b><span>{t("pay_review_q")}</span></div>
        <div className="kpi"><b>{money(monthSum._sum.amount ?? 0, locale).replace(` ${t("cur")}`, "")}</b><span>{t("pay_month_sum")}</span><small>{t("pay_count", monthSum._count)}</small></div>
      </div>
      <details className="cashbox">
        <summary className="btn ghost sm">+ {t("pay_cash_h")}</summary>
        <CashForm
          locale={locale}
          students={students.map((s) => ({ id: s.id, label: `${s.name} · ${formatPhone(s.phone)}` }))}
          courses={courses.map((c) => ({ id: c.id, name: L(c.name, locale), price: c.price, months: c.months }))}
        />
      </details>
      <form className="toolbar">
        <input type="search" name="q" placeholder={t("search")} defaultValue={sp.q ?? ""} aria-label={t("search")} />
        <select name="s" defaultValue={status ?? ""} aria-label={t("col_status")}>
          <option value="">{t("all_status")}</option>
          {STAT.map((s) => <option key={s} value={s}>{t(`ps_${s}`)}</option>)}
        </select>
        <select name="m" defaultValue={method ?? ""} aria-label={t("pay_method")}>
          <option value="">{t("pay_method")}</option>
          {METH.map((m) => <option key={m} value={m}>{t(`m_${m}`)}</option>)}
        </select>
        <button className="btn sm ghost" type="submit">{t("filter")}</button>
      </form>
      <div className="tbl-wrap">
        <table className="tight">
          <thead>
            <tr>
              <th>№</th><th>{t("col_date")}</th><th>{t("pay_student")}</th><th>{t("pay_course")}</th>
              <th>{t("pay_amount")}</th><th>{t("pay_method")}</th><th>{t("col_status")}</th><th />
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className={p.status === "REVIEW" ? "hl" : undefined}>
                <td className="mono">{p.number}</td>
                <td style={{ whiteSpace: "nowrap" }}>{fdate(p.paidAt ?? p.createdAt, locale)}</td>
                <td>
                  <Link href={`/${locale}/admin/students/${p.student.id}`}><b>{p.student.name}</b></Link>
                  <div className="muted mono" style={{ fontSize: 12 }}>{formatPhone(p.student.phone)}</div>
                  {p.note && <div className="muted" style={{ fontSize: 12 }}>“{p.note}”</div>}
                </td>
                <td>{p.courseId ? cname.get(p.courseId) ?? "—" : "—"}{p.months > 1 && <div className="muted" style={{ fontSize: 12 }}>{t("pay_month_n", p.months)}</div>}</td>
                <td className="mono" style={{ whiteSpace: "nowrap" }}>{money(p.amount, locale)}</td>
                <td>{t(`m_${p.method}`).split(" (")[0]}</td>
                <td>
                  <PayChip s={p.status} locale={locale} />
                  {p.adminNote && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{p.adminNote}</div>}
                </td>
                <td>
                  <div className="row" style={{ flexWrap: "wrap" }}>
                    {p.screenshotId && <a className="btn sm ghost" href={`/api/assets/${p.screenshotId}`} target="_blank" rel="noopener">{t("pay_view")}</a>}
                    {p.status === "REVIEW" && (
                      <>
                        <ArmButton action={approvePayment.bind(null, p.id, locale)} label={t("pay_approve")} locale={locale} cls="btn sm accent" />
                        <RejectForm id={p.id} locale={locale} />
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="empty">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

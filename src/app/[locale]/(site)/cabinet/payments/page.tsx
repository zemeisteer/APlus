import Link from "next/link";
import { db } from "@/lib/db";
import { requireStudent } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { fdate, L, money } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { enabledMethods } from "@/lib/pay/config";
import { NewPaymentForm } from "@/components/pay/PayForms";
import { PayChip } from "@/components/pay/PayChip";

export const metadata = { robots: { index: false } };

export default async function Payments({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const s = await requireStudent(locale);
  const [list, courses, settings, group] = await Promise.all([
    db.payment.findMany({ where: { studentId: s.id }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.course.findMany({ where: { active: true, price: { gt: 0 } }, orderBy: { sortOrder: "asc" } }),
    getSettings(),
    db.group.findFirst({ where: { members: { some: { studentId: s.id } }, courseId: { not: null } }, select: { courseId: true } }),
  ]);
  const methods = enabledMethods(settings);
  const cname = new Map(courses.map((c) => [c.id, L(c.name, locale)]));
  const allCourses = await db.course.findMany({ where: { id: { in: list.map((p) => p.courseId).filter((x): x is string => !!x) } } });
  for (const c of allCourses) cname.set(c.id, L(c.name, locale));
  return (
    <div className="wrap">
      <div className="page-head">
        <div className="ahead" style={{ margin: 0 }}>
          <h2>{t("pay_h")}</h2>
          <Link className="btn ghost sm" href={`/${locale}/cabinet`}>{t("r_back")}</Link>
        </div>
      </div>
      <div className="two" style={{ margin: "26px 0 70px", alignItems: "start" }}>
        {methods.length && courses.length ? (
          <NewPaymentForm
            locale={locale}
            methods={methods}
            defaultCourse={group?.courseId ?? undefined}
            courses={courses.map((c) => ({ id: c.id, name: L(c.name, locale), price: c.price, months: c.months }))}
          />
        ) : (
          <div className="panel"><h3>{t("pay_new")}</h3><p className="muted">{t("pay_none_methods")}</p></div>
        )}
        <section className="panel">
          <h3>{t("pay_hist")}</h3>
          {list.length ? (
            <div className="tbl-wrap">
              <table className="tight">
                <tbody>
                  {list.map((p) => (
                    <tr key={p.id}>
                      <td><span className="mono">#{p.number}</span><div className="muted" style={{ fontSize: 12 }}>{fdate(p.createdAt, locale)}</div></td>
                      <td>{p.courseId ? cname.get(p.courseId) ?? "—" : "—"}<div className="muted" style={{ fontSize: 12 }}>{t(`m_${p.method}`).split(" (")[0]} · {t("pay_month_n", p.months)}</div></td>
                      <td className="num" style={{ whiteSpace: "nowrap" }}><div className="mono" style={{ marginBottom: 4 }}>{money(p.amount, locale)}</div><PayChip s={p.status} locale={locale} /></td>
                      <td><Link className="btn sm ghost" href={`/${locale}/cabinet/payments/${p.id}`}>{t("open")}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">{t("pay_list_none")}</p>
          )}
        </section>
      </div>
    </div>
  );
}

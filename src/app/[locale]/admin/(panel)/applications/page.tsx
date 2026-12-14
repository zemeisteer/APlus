import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { fdate, L } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { matchesQuery } from "@/lib/admin-stats";
import { deleteApplication } from "@/actions/admin";
import { ArmButton, MakeStudentButton, StatusSelect } from "@/components/admin/controls";

const STAT = ["NEW", "CONTACTED", "ENROLLED", "DECLINED"] as const;

export default async function Applications({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; s?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireArea(locale, "applications");
  const sp = await searchParams;
  const status = (STAT as readonly string[]).includes(sp.s ?? "") ? (sp.s as (typeof STAT)[number]) : undefined;
  const all = await db.application.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, include: { course: true } });
  const rows = all.filter((a) => matchesQuery(sp.q ?? "", a.name, a.phone, a.ref));
  const qs = new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(status ? { s: status } : {}) }).toString();
  return (
    <>
      <div className="ahead">
        <h2>{t("ad_apps")}</h2>
        <a className="btn ghost sm" href={`/${locale}/admin/applications/export${qs ? "?" + qs : ""}`}>{t("export_csv")}</a>
      </div>
      <form className="toolbar">
        <input type="search" name="q" placeholder={t("search")} defaultValue={sp.q ?? ""} aria-label={t("search")} />
        <select name="s" defaultValue={status ?? ""} aria-label={t("col_status")}>
          <option value="">{t("all_status")}</option>
          {STAT.map((s) => <option key={s} value={s}>{t(`st_${s}`)}</option>)}
        </select>
        <button className="btn sm ghost" type="submit">{t("filter")}</button>
      </form>
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>№</th><th>{t("col_date")}</th><th>{t("col_name")}</th><th>{t("col_phone")}</th><th>{t("col_grade")}</th>
              <th>{t("col_course")}</th><th>{t("f_time")}</th><th>{t("col_status")}</th><th />
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td className="mono">{a.ref}</td>
                <td style={{ whiteSpace: "nowrap" }}>{fdate(a.createdAt, locale)}</td>
                <td>
                  <b>{a.name}</b>
                  {a.note && <div className="muted" style={{ fontSize: 12 }}>{a.note}</div>}
                </td>
                <td className="mono" style={{ whiteSpace: "nowrap" }}><a href={`tel:+${a.phone}`}>{formatPhone(a.phone)}</a></td>
                <td>{t(a.grade as "g9")}</td>
                <td>{a.course ? L(a.course.name, locale) : t("c_unsure")}</td>
                <td style={{ whiteSpace: "nowrap" }}>{t(a.time as "time_m")}</td>
                <td><StatusSelect id={a.id} status={a.status} locale={locale} /></td>
                <td>
                  <div className="row">
                    {a.studentId ? (
                      <Link className="btn sm ghost" href={`/${locale}/admin/students/${a.studentId}`}>{t("is_student")}</Link>
                    ) : (
                      <MakeStudentButton id={a.id} locale={locale} />
                    )}
                    <ArmButton action={deleteApplication.bind(null, a.id, locale)} label={t("del")} locale={locale} />
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={9} className="empty">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

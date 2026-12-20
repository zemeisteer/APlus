import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { L, money, schedule } from "@/lib/i18n";
import { ArmButton, SavedNote, Toggle } from "@/components/admin/controls";
import { deleteCourse, setCourseActive } from "@/actions/admin";

export default async function Courses({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireArea(locale, "courses");
  const courses = await db.course.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { _count: { select: { applications: true, groups: true } } } });
  return (
    <>
      <div className="ahead">
        <h2>{t("ad_courses")}</h2>
        <Link className="btn sm" href={`/${locale}/admin/courses/new`}>{t("add_course")}</Link>
      </div>
      <div className="lead-box"><p>{t("ad_co_lead")}</p></div>
      <SavedNote show={!!(await searchParams).saved} locale={locale} />
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("col_course")}</th><th>{t("co_target")}</th><th>{t("co_sched")}</th><th className="num">{t("f_price")}</th>
              <th className="num">{t("co_seats")}</th><th className="num">{t("co_n_groups")}</th><th className="num">{t("ad_apps")}</th><th>{t("f_active")}</th><th />
            </tr>
          </thead>
          <tbody>
            {courses.map((c) => (
              <tr key={c.id}>
                <td><b>{L(c.name, locale)}</b></td>
                <td>{c.target}</td>
                <td style={{ whiteSpace: "nowrap" }}>{schedule(c.days, c.time, locale)}</td>
                <td className="num" style={{ whiteSpace: "nowrap" }}>{money(c.price, locale)}</td>
                <td className="num">{c.seats}</td>
                <td className="num"><Link href={`/${locale}/admin/courses/${c.id}#groups`}>{c._count.groups}</Link></td>
                <td className="num">{c._count.applications}</td>
                <td><Toggle checked={c.active} action={setCourseActive.bind(null, c.id, locale)} label={t("f_active")} /></td>
                <td>
                  <div className="row">
                    <Link className="btn sm ghost" href={`/${locale}/admin/courses/${c.id}`}>{t("edit")}</Link>
                    <ArmButton action={deleteCourse.bind(null, c.id, locale)} label={t("del")} locale={locale} />
                  </div>
                </td>
              </tr>
            ))}
            {courses.length === 0 && <tr><td colSpan={9} className="empty">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

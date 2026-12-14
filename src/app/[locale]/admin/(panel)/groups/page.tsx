import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { L } from "@/lib/i18n";
import { isOffice, requireArea, scopeGroupIds } from "@/lib/staff";
import { studentRows } from "@/lib/admin-stats";
import { groupSchedule } from "@/lib/schedule";
import { NewGroupButton } from "@/components/admin/GroupForm";

export default async function Groups({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ err?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireArea(locale, "groups");
  const office = isOffice(me);
  const scope = await scopeGroupIds(me);
  const [groups, rows, courses, teachers] = await Promise.all([
    db.group.findMany({ where: scope === null ? {} : { id: { in: scope } }, orderBy: [{ active: "desc" }, { name: "asc" }], include: { course: true, teacher: true } }),
    studentRows(scope),
    office ? db.course.findMany({ orderBy: { sortOrder: "asc" } }) : [],
    office ? db.admin.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }) : [],
  ]);
  const err = (await searchParams).err;
  return (
    <>
      <div className="ahead">
        <div>
          <h2>{t("ad_groups")}</h2>
        </div>
        {office && <NewGroupButton locale={locale} courses={courses.map((c) => ({ id: c.id, name: L(c.name, locale) }))} teachers={teachers} />}
      </div>
      {office && (
        <div className="lead-box">
          <p>{t("grp_lead")}</p>
        </div>
      )}
      {err && <div className="err" role="alert">{t("err_name")}</div>}
      {!office && groups.length === 0 && <div className="note">{t("grp_mine_none")}</div>}
      <div className="tbl-wrap">
        <table className="rt">
          <thead>
            <tr>
              <th>{t("grp_name")}</th><th>{t("grp_course")}</th><th>{t("grp_teacher")}</th><th>{t("grp_sched")}</th>
              <th className="num">{t("grp_members")}</th><th>{t("col_status")}</th><th />
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => {
              const m = rows.filter((r) => r.groupIds.includes(g.id));
              const n = (s: string) => m.filter((r) => r.status === s).length;
              return (
                <tr key={g.id} className={g.active ? undefined : "off"}>
                  <td className="rt-main"><Link href={`/${locale}/admin/groups/${g.id}`}><b>{g.name}</b></Link></td>
                  <td data-l={t("grp_course")}>{g.course ? L(g.course.name, locale) : "—"}</td>
                  <td data-l={t("grp_teacher")}>{g.teacher?.name ?? <span className="muted">{t("grp_unassigned")}</span>}</td>
                  <td data-l={t("grp_sched")} className="nowrap">{groupSchedule(g, locale) || "—"}</td>
                  <td data-l={t("grp_members")} className="num">{m.length}</td>
                  <td data-l={t("col_status")} className="nowrap">
                    <span className="chip good" title={t("stt_active")}>{n("active")}</span>{" "}
                    <span className="chip warn" title={t("stt_slip")}>{n("slip")}</span>{" "}
                    <span className="chip bad" title={t("stt_off")}>{n("off")}</span>
                  </td>
                  <td className="rt-act"><Link className="btn sm ghost" href={`/${locale}/admin/groups/${g.id}`}>{t("open")}</Link></td>
                </tr>
              );
            })}
            {groups.length === 0 && <tr><td colSpan={7} className="empty">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

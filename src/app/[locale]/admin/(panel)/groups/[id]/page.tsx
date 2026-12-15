import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { L } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { isOffice, requireArea, scopeGroupIds } from "@/lib/staff";
import { studentRows } from "@/lib/admin-stats";
import { groupSchedule } from "@/lib/schedule";
import { Strip } from "@/components/Heatmap";
import { ArmButton } from "@/components/admin/controls";
import { AddMember, GroupFields } from "@/components/admin/GroupForm";
import { deleteGroup, removeFromGroup, saveGroup } from "@/actions/admin";
import { SttChip, agoText } from "../../StatusChip";

export default async function GroupDetail({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ saved?: string; err?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireArea(locale, "groups");
  const office = isOffice(me);
  const scope = await scopeGroupIds(me);
  if (scope !== null && !scope.includes(id)) notFound();
  const g = await db.group.findUnique({ where: { id }, include: { course: true, teacher: true } });
  if (!g) notFound();
  const [members, courses, teachers, others] = await Promise.all([
    studentRows([id]),
    office ? db.course.findMany({ orderBy: { sortOrder: "asc" } }) : [],
    office ? db.admin.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }) : [],
    office
      ? db.student.findMany({
          where: { deletedAt: null, groups: { none: { groupId: id } } },
          orderBy: { name: "asc" },
          select: { id: true, name: true, phone: true, groups: { select: { group: { select: { name: true } } } } },
        })
      : [],
  ]);
  const sched = groupSchedule(g, locale);
  return (
    <>
      <div className="ahead">
        <div>
          <h2>{g.name}</h2>
          <p className="sub-t">{[g.course ? L(g.course.name, locale) : "", sched, g.teacher?.name ?? ""].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="row">
          {office && (
            <ArmButton
              action={deleteGroup.bind(null, g.id, locale)}
              label={t("del")}
              locale={locale}
              cls="btn sm ghost danger"
              confirm={`${t("confirm_del")} — ${g.name}. ${t("grp_del_hint")}`}
            />
          )}
          <Link className="btn sm ghost" href={`/${locale}/admin/groups`}>{t("back")}</Link>
        </div>
      </div>
      {office && (
        <form action={saveGroup} className="panel" style={{ marginBottom: 22 }}>
          <h3>{t("grp_edit")}</h3>
          <GroupFields
            locale={locale}
            courses={courses.map((c) => ({ id: c.id, name: L(c.name, locale) }))}
            teachers={teachers}
            g={{ id: g.id, name: g.name, courseId: g.courseId, teacherId: g.teacherId, days: g.days, time: g.time, endTime: g.endTime, active: g.active, schedule: g.schedule }}
          />
          {sp.err && <div className="err" role="alert">{t("err_name")}</div>}
          <div className="row end" style={{ marginTop: 14 }}><button className="btn accent" type="submit">{t("save")}</button></div>
        </form>
      )}
      <section className="panel">
        <div className="ahead" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{t("grp_members")} · {members.length}</h3>
          {office && others.length > 0 && (
            <AddMember
              groupId={g.id}
              locale={locale}
              options={others.map((s) => ({
                id: s.id,
                label: s.name,
                sub: [formatPhone(s.phone), ...s.groups.map((x) => x.group.name)].join(" · "),
                search: s.phone,
              }))}
            />
          )}
        </div>
        <div className="tbl-wrap">
          <table className="rt tight">
            <thead><tr><th>{t("col_name")}</th><th>{t("col_status")}</th><th>{t("col_last")}</th><th className="num">{t("col_q30")}</th><th>{t("col_28")}</th><th className="num">{t("best_sc")}</th><th /></tr></thead>
            <tbody>
              {members.map((r) => (
                <tr key={r.id}>
                  <td className="rt-main"><Link href={`/${locale}/admin/students/${r.id}`}><b>{r.name}</b></Link><div className="muted mono" style={{ fontSize: 12 }}>{formatPhone(r.phone)}</div></td>
                  <td data-l={t("col_status")}><SttChip s={r.status} locale={locale} /></td>
                  <td data-l={t("col_last")} className="nowrap">{agoText(r.ago, locale)}</td>
                  <td data-l={t("col_q30")} className="num">{r.r30.q}</td>
                  <td data-l={t("col_28")}><Strip map={r.map} locale={locale} /></td>
                  <td data-l={t("best_sc")} className="num mono">{r.best ?? "–"}</td>
                  <td className="rt-act">
                    <div className="row">
                      <Link className="btn sm ghost" href={`/${locale}/admin/students/${r.id}`}>{t("open")}</Link>
                      {office && (
                        <ArmButton
                          action={removeFromGroup.bind(null, g.id, r.id, locale)}
                          label={t("grp_remove")}
                          locale={locale}
                          cls="btn sm text"
                          confirm={`${t("grp_remove_q")} ${r.name}`}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {members.length === 0 && <tr><td colSpan={7} className="empty">{t("empty")}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

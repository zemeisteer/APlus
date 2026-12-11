import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { L } from "@/lib/i18n";
import { isAdminRole, scopeGroupIds } from "@/lib/staff";
import { studentRows } from "@/lib/admin-stats";
import { saveGroup } from "@/actions/admin";

export default async function Groups({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ err?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireAdmin(locale);
  const isAdmin = isAdminRole(me);
  const scope = await scopeGroupIds(me);
  const [groups, rows, courses, teachers] = await Promise.all([
    db.group.findMany({ where: scope === null ? {} : { id: { in: scope } }, orderBy: [{ active: "desc" }, { name: "asc" }], include: { course: true, teacher: true } }),
    studentRows(scope),
    isAdmin ? db.course.findMany({ orderBy: { sortOrder: "asc" } }) : [],
    isAdmin ? db.admin.findMany({ where: { active: true }, orderBy: { name: "asc" } }) : [],
  ]);
  const err = (await searchParams).err;
  return (
    <>
      <div className="ahead"><h2>{t("ad_groups")}</h2></div>
      {!isAdmin && groups.length === 0 && <div className="note">{t("grp_mine_none")}</div>}
      {isAdmin && (
        <form action={saveGroup} className="panel" style={{ marginBottom: 22 }}>
          <input type="hidden" name="locale" value={locale} />
          <h3 style={{ marginTop: 0 }}>{t("grp_new")}</h3>
          <div className="form-grid">
            <div className="field"><label htmlFor="g-name">{t("grp_name")}</label><input id="g-name" name="name" type="text" maxLength={80} required placeholder="SAT-A1" /></div>
            <div className="field"><label htmlFor="g-sch">{t("grp_sched")}</label><input id="g-sch" name="schedule" type="text" maxLength={80} placeholder="Du/Cho/Ju 17:00" /></div>
            <div className="field">
              <label htmlFor="g-course">{t("grp_course")}</label>
              <select id="g-course" name="courseId" defaultValue=""><option value="">—</option>{courses.map((c) => <option key={c.id} value={c.id}>{L(c.name, locale)}</option>)}</select>
            </div>
            <div className="field">
              <label htmlFor="g-teach">{t("grp_teacher")}</label>
              <select id="g-teach" name="teacherId" defaultValue=""><option value="">{t("grp_unassigned")}</option>{teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            </div>
            {err && <div className="err full" role="alert">{t("err_name")}</div>}
          </div>
          <div className="row end" style={{ marginTop: 14 }}><button className="btn accent" type="submit">{t("save")}</button></div>
        </form>
      )}
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("grp_name")}</th><th>{t("grp_course")}</th><th>{t("grp_teacher")}</th><th>{t("grp_sched")}</th>
              <th className="num">{t("grp_members")}</th><th>{t("col_status")}</th><th />
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => {
              const m = rows.filter((r) => r.groupId === g.id);
              const n = (s: string) => m.filter((r) => r.status === s).length;
              return (
                <tr key={g.id} style={g.active ? undefined : { opacity: 0.55 }}>
                  <td><b>{g.name}</b></td>
                  <td>{g.course ? L(g.course.name, locale) : "—"}</td>
                  <td>{g.teacher?.name ?? <span className="muted">{t("grp_unassigned")}</span>}</td>
                  <td>{g.schedule || "—"}</td>
                  <td className="num">{m.length}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <span className="chip good" title={t("stt_active")}>{n("active")}</span>{" "}
                    <span className="chip warn" title={t("stt_slip")}>{n("slip")}</span>{" "}
                    <span className="chip bad" title={t("stt_off")}>{n("off")}</span>
                  </td>
                  <td><Link className="btn sm ghost" href={`/${locale}/admin/groups/${g.id}`}>{t("open")}</Link></td>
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

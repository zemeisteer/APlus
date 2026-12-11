import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { L } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { isAdminRole, scopeGroupIds } from "@/lib/staff";
import { studentRows } from "@/lib/admin-stats";
import { Strip } from "@/components/Heatmap";
import { ArmButton, SavedNote } from "@/components/admin/controls";
import { deleteGroup, saveGroup, setStudentGroup } from "@/actions/admin";
import { SttChip, agoText } from "../../StatusChip";

export default async function GroupDetail({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ saved?: string; err?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireAdmin(locale);
  const isAdmin = isAdminRole(me);
  const scope = await scopeGroupIds(me);
  if (scope !== null && !scope.includes(id)) notFound();
  const g = await db.group.findUnique({ where: { id }, include: { course: true, teacher: true } });
  if (!g) notFound();
  const [members, courses, teachers, others] = await Promise.all([
    studentRows([id]),
    isAdmin ? db.course.findMany({ orderBy: { sortOrder: "asc" } }) : [],
    isAdmin ? db.admin.findMany({ where: { active: true }, orderBy: { name: "asc" } }) : [],
    isAdmin ? db.student.findMany({ where: { OR: [{ groupId: null }, { groupId: { not: id } }] }, orderBy: { name: "asc" }, select: { id: true, name: true, phone: true, group: { select: { name: true } } } }) : [],
  ]);
  return (
    <>
      <div className="ahead">
        <h2>{g.name}</h2>
        <div className="row">
          {isAdmin && <ArmButton action={deleteGroup.bind(null, g.id, locale)} label={t("del")} locale={locale} cls="btn sm ghost" />}
          <Link className="btn sm ghost" href={`/${locale}/admin/groups`}>{t("back")}</Link>
        </div>
      </div>
      <SavedNote show={!!sp.saved} locale={locale} />
      {isAdmin ? (
        <form action={saveGroup} className="panel" style={{ marginBottom: 22 }}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="id" value={g.id} />
          <div className="form-grid">
            <div className="field"><label htmlFor="g-name">{t("grp_name")}</label><input id="g-name" name="name" type="text" maxLength={80} defaultValue={g.name} required /></div>
            <div className="field"><label htmlFor="g-sch">{t("grp_sched")}</label><input id="g-sch" name="schedule" type="text" maxLength={80} defaultValue={g.schedule} /></div>
            <div className="field">
              <label htmlFor="g-course">{t("grp_course")}</label>
              <select id="g-course" name="courseId" defaultValue={g.courseId ?? ""}><option value="">—</option>{courses.map((c) => <option key={c.id} value={c.id}>{L(c.name, locale)}</option>)}</select>
            </div>
            <div className="field">
              <label htmlFor="g-teach">{t("grp_teacher")}</label>
              <select id="g-teach" name="teacherId" defaultValue={g.teacherId ?? ""}><option value="">{t("grp_unassigned")}</option>{teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            </div>
            <label className="row full" style={{ gap: 8 }}><input type="checkbox" name="active" defaultChecked={g.active} /> {t("f_active")}</label>
            {sp.err && <div className="err full" role="alert">{t("err_name")}</div>}
            <p className="muted full" style={{ fontSize: 13, margin: 0 }}>{t("grp_del_hint")}</p>
          </div>
          <div className="row end" style={{ marginTop: 14 }}><button className="btn accent" type="submit">{t("save")}</button></div>
        </form>
      ) : (
        <div className="chips" style={{ marginBottom: 16 }}>
          {g.course && <span className="chip">{L(g.course.name, locale)}</span>}
          {g.schedule && <span className="chip">{g.schedule}</span>}
        </div>
      )}
      <section className="panel">
        <div className="ahead" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{t("grp_members")} · {members.length}</h3>
          {isAdmin && others.length > 0 && (
            <form action={setStudentGroup} className="row">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="groupId" value={g.id} />
              <select name="studentId" aria-label={t("grp_add_stu")} required defaultValue="">
                <option value="" disabled>{t("grp_add_stu")}</option>
                {others.map((s) => <option key={s.id} value={s.id}>{s.name} · {formatPhone(s.phone)}{s.group ? ` (${s.group.name})` : ""}</option>)}
              </select>
              <button className="btn sm" type="submit">+</button>
            </form>
          )}
        </div>
        <div className="tbl-wrap">
          <table className="tight">
            <thead><tr><th>{t("col_name")}</th><th>{t("col_status")}</th><th>{t("col_last")}</th><th className="num">{t("col_q30")}</th><th>{t("col_28")}</th><th className="num">{t("best_sc")}</th><th /></tr></thead>
            <tbody>
              {members.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.name}</b><div className="muted mono" style={{ fontSize: 12 }}>{formatPhone(r.phone)}</div></td>
                  <td><SttChip s={r.status} locale={locale} /></td>
                  <td style={{ whiteSpace: "nowrap" }}>{agoText(r.ago, locale)}</td>
                  <td className="num">{r.r30.q}</td>
                  <td><Strip map={r.map} locale={locale} /></td>
                  <td className="num mono">{r.best ?? "–"}</td>
                  <td>
                    <div className="row">
                      <Link className="btn sm ghost" href={`/${locale}/admin/students/${r.id}`}>{t("open")}</Link>
                      {isAdmin && (
                        <form action={setStudentGroup}>
                          <input type="hidden" name="locale" value={locale} />
                          <input type="hidden" name="studentId" value={r.id} />
                          <input type="hidden" name="groupId" value="" />
                          <button className="btn sm text" type="submit" title={t("grp_remove")}>✕</button>
                        </form>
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

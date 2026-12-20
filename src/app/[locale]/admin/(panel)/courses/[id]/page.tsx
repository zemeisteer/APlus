import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { dayNames, L, type LText } from "@/lib/i18n";
import { groupSchedule } from "@/lib/schedule";
import { aiEnabled } from "@/lib/ai";
import { LangFields, TranslateBar } from "@/components/admin/LangFields";
import { NewGroupButton } from "@/components/admin/GroupForm";
import { TimeInput } from "@/components/admin/ui";
import { saveCourse } from "@/actions/admin";
import { loadKeys } from "@/lib/keys";

export default async function CourseEdit({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireArea(locale, "courses");
  await loadKeys();
  const { id } = await params;
  const found = id === "new" ? null : await db.course.findUnique({ where: { id } });
  if (id !== "new" && !found) notFound();
  const c = found ?? { id: "", name: {}, desc: {}, target: "", months: 3, days: [1, 3, 5], time: "15:00", price: 1000000, seats: 10, sortOrder: 0, active: true };
  const name = c.name as LText;
  const desc = c.desc as LText;
  const D = dayNames(locale);
  const ai = aiEnabled();
  const [groups, courses, teachers] = c.id
    ? await Promise.all([
        db.group.findMany({ where: { courseId: c.id }, orderBy: [{ active: "desc" }, { name: "asc" }], include: { teacher: true, _count: { select: { members: true } } } }),
        db.course.findMany({ orderBy: { sortOrder: "asc" } }),
        db.admin.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
      ])
    : [[], [], []];
  return (
    <>
      <div className="ahead"><h2>{c.id ? L(name, locale) || t("edit") : t("add_course")}</h2></div>
      <div className="lead-box"><p>{t("ad_co_lead")}</p></div>
      {(await searchParams).err && <div className="note">{t("err_name")}</div>}
      <form className="panel" action={saveCourse}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={c.id} />
        <div className="form-grid">
          <div className="field full"><TranslateBar locale={locale} ai={ai} /></div>
          <div className="field full"><LangFields prefix="n" id="c-n" label={t("co_name")} values={name} locale={locale} ai={ai} required maxLength={120} /></div>
          <div className="field full"><LangFields prefix="d" id="c-d" label={t("co_desc")} values={desc} locale={locale} ai={ai} multiline maxLength={1000} /></div>
          <div className="field"><label htmlFor="c-t">{t("f_target")}</label><input id="c-t" name="target" type="text" defaultValue={c.target} /></div>
          <div className="field"><label htmlFor="c-m">{t("f_months")}</label><input id="c-m" name="months" type="number" min={1} defaultValue={c.months} /></div>
          <div className="field full">
            <span className="lbl">{t("co_sched_default")}</span>
            <div className="pills">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <label className="pill" key={d}><input type="checkbox" name="day" value={d} defaultChecked={c.days.includes(d)} /><span>{D[d]}</span></label>
              ))}
            </div>
          </div>
          <div className="field"><label htmlFor="c-tm">{t("f_start")}</label><TimeInput id="c-tm" name="time" defaultValue={c.time} /></div>
          <div className="field"><label htmlFor="c-s">{t("f_seats")}</label><input id="c-s" name="seats" type="number" min={0} defaultValue={c.seats} /></div>
          <div className="field"><label htmlFor="c-p">{t("f_price")}</label><input id="c-p" name="price" type="number" min={0} step={10000} defaultValue={c.price} /></div>
          <div className="field"><label htmlFor="c-o">{t("f_order")}</label><input id="c-o" name="sortOrder" type="number" defaultValue={c.sortOrder} /></div>
          <div className="field full"><label className="row" style={{ gap: 10 }}><input type="checkbox" name="active" defaultChecked={c.active} /> {t("f_active")}</label></div>
        </div>
        <div className="row end" style={{ marginTop: 20 }}>
          <Link className="btn ghost" href={`/${locale}/admin/courses`}>{t("cancel")}</Link>
          <button className="btn accent" type="submit">{t("save")}</button>
        </div>
      </form>
      {c.id && (
        <section className="panel" id="groups" style={{ marginTop: 20 }}>
          <div className="ahead">
            <h3>{t("co_groups_h")}</h3>
            <NewGroupButton locale={locale} courses={courses.map((x) => ({ id: x.id, name: L(x.name, locale) }))} teachers={teachers} defCourse={c.id} label={t("co_new_group")} />
          </div>
          {groups.length === 0 ? (
            <p className="muted">{t("co_groups_none")}</p>
          ) : (
            <table className="rt">
              <thead><tr><th>{t("grp_name")}</th><th>{t("grp_teacher")}</th><th>{t("co_sched")}</th><th className="num">{t("grp_members")}</th></tr></thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.id} className={g.active ? undefined : "off"}>
                    <td className="rt-main" data-l={t("grp_name")}><Link href={`/${locale}/admin/groups/${g.id}`}><b>{g.name}</b></Link></td>
                    <td data-l={t("grp_teacher")}>{g.teacher?.name ?? "—"}</td>
                    <td data-l={t("co_sched")}>{groupSchedule(g, locale) || "—"}</td>
                    <td className="num" data-l={t("grp_members")}>{g._count.members}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </>
  );
}

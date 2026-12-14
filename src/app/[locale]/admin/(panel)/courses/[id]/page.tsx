import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { dayNames, LOCALES, type LText } from "@/lib/i18n";
import { saveCourse } from "@/actions/admin";

export default async function CourseEdit({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireArea(locale, "courses");
  const { id } = await params;
  const found = id === "new" ? null : await db.course.findUnique({ where: { id } });
  if (id !== "new" && !found) notFound();
  const c = found ?? { id: "", name: {}, desc: {}, target: "", months: 3, days: [1, 3, 5], time: "15:00", price: 1000000, seats: 10, sortOrder: 0, active: true };
  const name = c.name as LText;
  const desc = c.desc as LText;
  const D = dayNames(locale);
  return (
    <>
      <div className="ahead"><h2>{c.id ? t("edit") : t("add_course")}</h2></div>
      {(await searchParams).err && <div className="note">{t("err_name")}</div>}
      <form className="panel" action={saveCourse}>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={c.id} />
        <div className="form-grid">
          {LOCALES.map((l) => (
            <div className="field full" key={`n${l}`}>
              <label htmlFor={`c-n-${l}`}>{t(`nm_${l}`)}</label>
              <input id={`c-n-${l}`} name={`n_${l}`} type="text" defaultValue={name[l] ?? ""} required={l === "uz"} />
            </div>
          ))}
          {LOCALES.map((l) => (
            <div className="field full" key={`d${l}`}>
              <label htmlFor={`c-d-${l}`}>{t(`ds_${l}`)}</label>
              <textarea id={`c-d-${l}`} name={`d_${l}`} defaultValue={desc[l] ?? ""} />
            </div>
          ))}
          <div className="field"><label htmlFor="c-t">{t("f_target")}</label><input id="c-t" name="target" type="text" defaultValue={c.target} /></div>
          <div className="field"><label htmlFor="c-m">{t("f_months")}</label><input id="c-m" name="months" type="number" min={1} defaultValue={c.months} /></div>
          <div className="field full">
            <span className="lbl">{t("f_days")}</span>
            <div className="days">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <label key={d}><input type="checkbox" name="day" value={d} defaultChecked={c.days.includes(d)} /> {D[d]}</label>
              ))}
            </div>
          </div>
          <div className="field"><label htmlFor="c-tm">{t("f_start")}</label><input id="c-tm" name="time" type="time" defaultValue={c.time} /></div>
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
    </>
  );
}

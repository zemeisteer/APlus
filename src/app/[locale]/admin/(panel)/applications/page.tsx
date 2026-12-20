import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { can, requireArea } from "@/lib/staff";
import { fdate, L } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { matchesQuery } from "@/lib/admin-stats";
import { deleteApplication } from "@/actions/admin";
import { ArmButton, MakeStudentButton, StatusSelect } from "@/components/admin/controls";
import { AddApplicationButton, Board } from "@/components/admin/Applications";
import { SOURCES } from "@/lib/import-rules";
import { IoButtons } from "@/components/admin/IoButtons";
import { AutoSelect, LiveSearch } from "@/components/admin/AutoSelect";
import { PagerLinks } from "@/components/admin/PagerLinks";
import { pageHref, paginate } from "@/lib/paging";

const STAT = ["NEW", "CONTACTED", "ENROLLED", "DECLINED"] as const;

export default async function Applications({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; s?: string; src?: string; view?: string; page?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireArea(locale, "applications");
  const sp = await searchParams;
  const board = sp.view === "board";
  const status = (STAT as readonly string[]).includes(sp.s ?? "") ? (sp.s as (typeof STAT)[number]) : undefined;
  const source = (SOURCES as readonly string[]).includes(sp.src ?? "") ? (sp.src as (typeof SOURCES)[number]) : undefined;
  const [all, courses] = await Promise.all([
    db.application.findMany({
      where: { ...(status && !board ? { status } : {}), ...(source ? { source } : {}) },
      orderBy: { createdAt: "desc" },
      include: { course: true },
    }),
    db.course.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  const rows = all.filter((a) => matchesQuery(sp.q ?? "", a.name, a.phone, a.ref));
  const pg = paginate(rows, sp.page, 25);
  const keep = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(status ? { s: status } : {}), ...(source ? { src: source } : {}), ...extra });
    const s = p.toString();
    return s ? "?" + s : "";
  };
  const filterQs = keep({}).slice(1);
  const toStudent = can(me, "students");
  return (
    <>
      <div className="ahead">
        <h2>{t("ad_apps")}</h2>
        <div className="row">
          <IoButtons kind="applications" locale={locale} query={filterQs} />
          <AddApplicationButton locale={locale} courses={courses.map((c) => ({ id: c.id, name: L(c.name, locale) }))} />
        </div>
      </div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 12, flexWrap: "wrap" }}>
        <div className="seg" role="tablist" aria-label={t("view_table")}>
          <Link role="tab" aria-selected={!board} className={!board ? "on" : undefined} href={`/${locale}/admin/applications${keep({})}`}>{t("view_table")}</Link>
          <Link role="tab" aria-selected={board} className={board ? "on" : undefined} href={`/${locale}/admin/applications${keep({ view: "board" })}`}>{t("view_board")}</Link>
        </div>
      </div>
      <form className="toolbar">
        {board && <input type="hidden" name="view" value="board" />}
        <LiveSearch name="q" placeholder={t("search_ph")} defaultValue={sp.q ?? ""} aria-label={t("search")} className="grow" />
        {!board && (
          <AutoSelect name="s" defaultValue={status ?? ""} aria-label={t("col_status")}>
            <option value="">{t("all_status")}</option>
            {STAT.map((s) => <option key={s} value={s}>{t(`st_${s}`)}</option>)}
          </AutoSelect>
        )}
        <AutoSelect name="src" defaultValue={source ?? ""} aria-label={t("app_source")}>
          <option value="">{t("all_sources")}</option>
          {SOURCES.map((s) => <option key={s} value={s}>{t(`src_${s}`)}</option>)}
        </AutoSelect>
      </form>
      {board ? (
        <Board
          locale={locale}
          cards={pg.rows.map((a) => ({
            id: a.id, ref: a.ref, name: a.name, phone: a.phone, phoneText: formatPhone(a.phone),
            course: a.course ? L(a.course.name, locale) : t("c_unsure"), source: a.source,
            date: fdate(a.createdAt, locale), status: a.status, note: a.note, studentId: a.studentId,
          }))}
        />
      ) : (
        <div className="tbl-wrap">
          <table className="rt">
            <thead>
              <tr>
                <th>№</th><th>{t("col_name")}</th><th>{t("col_phone")}</th><th>{t("col_course")}</th>
                <th>{t("app_source")}</th><th>{t("col_date")}</th><th>{t("col_status")}</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td data-l="№" className="mono nowrap">{a.ref}</td>
                  <td className="rt-main">
                    <b>{a.name}</b>
                    <span className="sub-t">{t(a.grade as "g9")} · {t(a.time as "time_m")}</span>
                    {a.note && <span className="sub-t">{a.note}</span>}
                  </td>
                  <td data-l={t("col_phone")} className="mono nowrap"><a href={`tel:+${a.phone}`}>{formatPhone(a.phone)}</a></td>
                  <td data-l={t("col_course")}>{a.course ? L(a.course.name, locale) : t("c_unsure")}</td>
                  <td data-l={t("app_source")}><span className={`chip src-${a.source}`}>{t(`src_${a.source}`)}</span></td>
                  <td data-l={t("col_date")} className="nowrap">{fdate(a.createdAt, locale)}</td>
                  <td data-l={t("col_status")}><StatusSelect id={a.id} status={a.status} locale={locale} /></td>
                  <td className="rt-act">
                    <div className="row">
                      {a.studentId ? (
                        <Link className="btn sm ghost" href={`/${locale}/admin/students/${a.studentId}`}>{t("is_student")}</Link>
                      ) : toStudent ? (
                        <MakeStudentButton id={a.id} locale={locale} />
                      ) : null}
                      <ArmButton action={deleteApplication.bind(null, a.id, locale)} label={t("del")} locale={locale} confirm={`${t("confirm_del")} — ${a.ref} ${a.name}`} />
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={8} className="empty">{t("empty")}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {!board && (
        <PagerLinks {...pg} locale={locale} href={(n) => pageHref(`/${locale}/admin/applications`, sp, n)} />
      )}
    </>
  );
}

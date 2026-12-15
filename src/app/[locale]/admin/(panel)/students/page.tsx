import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { AutoSelect, LiveSearch } from "@/components/admin/AutoSelect";
import { PagerLinks } from "@/components/admin/PagerLinks";
import { pageHref, paginate } from "@/lib/paging";
import { isOffice, requireArea, scopeGroupIds } from "@/lib/staff";
import { fdate } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { matchesQuery, studentRows } from "@/lib/admin-stats";
import { StudentFormButton } from "@/components/admin/StudentForm";
import { IoButtons } from "@/components/admin/IoButtons";
import { SttChip } from "../StatusChip";

export default async function Students({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; g?: string; page?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const sp = await searchParams;
  const q = sp.q ?? "";
  const me = await requireArea(locale, "students");
  const office = isOffice(me);
  const scope = await scopeGroupIds(me);
  const groups = await db.group.findMany({ where: scope === null ? {} : { id: { in: scope } }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const g = groups.some((x) => x.id === sp.g) ? sp.g! : sp.g === "none" && scope === null ? "none" : "";
  const all = await studentRows(scope);
  const rows = all
    .filter((r) => (g === "" ? true : g === "none" ? r.groupIds.length === 0 : r.groupIds.includes(g)))
    .filter((r) => matchesQuery(q, r.name, r.phone, r.groupName))
    .reverse();
  const filtered = q !== "" || g !== "";
  const pg = paginate(rows, sp.page, 25);
  return (
    <>
      <div className="ahead">
        <div>
          <h2>{t("ad_students")}</h2>
          <p className="sub-t">{t("stu_found").replace("{0}", String(rows.length))}</p>
        </div>
        {office && (
          <div className="row">
            <IoButtons kind="students" locale={locale} query={new URLSearchParams({ ...(q ? { q } : {}), ...(g ? { g } : {}) }).toString()} />
            <StudentFormButton locale={locale} groups={groups} />
          </div>
        )}
      </div>
      {scope !== null && scope.length === 0 && <div className="note">{t("grp_mine_none")}</div>}
      <form className="toolbar">
        <LiveSearch name="q" placeholder={t("search_ph")} defaultValue={q} aria-label={t("search")} className="grow" />
        {groups.length > 0 && (
          <AutoSelect name="g" defaultValue={g} aria-label={t("ad_groups")}>
            <option value="">{t("grp_all")}</option>
            {groups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            {scope === null && <option value="none">{t("grp_none")}</option>}
          </AutoSelect>
        )}
        {filtered && <Link className="btn sm text" href={`/${locale}/admin/students`}>✕</Link>}
      </form>
      <div className="tbl-wrap">
        <table className="rt">
          <thead>
            <tr>
              <th>{t("col_name")}</th><th>{t("col_phone")}</th><th>{t("ad_groups")}</th><th>{t("joined")}</th><th>{t("col_status")}</th>
              <th className="num">{t("attempts")}</th><th className="num">{t("best_sc")}</th><th />
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((s) => (
              <tr key={s.id}>
                <td className="rt-main"><Link href={`/${locale}/admin/students/${s.id}`}><b>{s.name}</b></Link></td>
                <td data-l={t("col_phone")} className="mono nowrap">{formatPhone(s.phone)}</td>
                <td data-l={t("ad_groups")}>{s.groupName || <span className="muted">—</span>}</td>
                <td data-l={t("joined")} className="nowrap">{fdate(s.createdAt, locale)}</td>
                <td data-l={t("col_status")}><SttChip s={s.status} locale={locale} /></td>
                <td data-l={t("attempts")} className="num">{s.attempts}</td>
                <td data-l={t("best_sc")} className="num mono"><b>{s.best ?? "–"}</b></td>
                <td className="rt-act"><Link className="btn sm ghost" href={`/${locale}/admin/students/${s.id}`}>{t("open")}</Link></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="empty">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
      <PagerLinks {...pg} locale={locale} href={(n) => pageHref(`/${locale}/admin/students`, sp, n)} />
    </>
  );
}

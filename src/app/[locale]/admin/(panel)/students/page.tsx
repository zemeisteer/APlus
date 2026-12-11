import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { AutoSelect } from "@/components/admin/AutoSelect";
import { scopeGroupIds } from "@/lib/staff";
import { fdate } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { matchesQuery, studentRows } from "@/lib/admin-stats";
import { AddStudentForm } from "@/components/admin/controls";
import { SttChip } from "../StatusChip";

export default async function Students({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; g?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const sp = await searchParams;
  const q = sp.q ?? "";
  const me = await requireAdmin(locale);
  const scope = await scopeGroupIds(me);
  const groups = await db.group.findMany({ where: scope === null ? {} : { id: { in: scope } }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const g = groups.some((x) => x.id === sp.g) ? sp.g! : sp.g === "none" && scope === null ? "none" : "";
  const rows = (await studentRows(scope))
    .filter((r) => (g === "" ? true : g === "none" ? !r.groupId : r.groupId === g))
    .filter((r) => matchesQuery(q, r.name, r.phone, r.groupName))
    .reverse();
  return (
    <>
      <div className="ahead"><h2>{t("ad_students")}</h2></div>
      {scope === null && <AddStudentForm locale={locale} groups={groups} />}
      {scope !== null && scope.length === 0 && <div className="note">{t("grp_mine_none")}</div>}
      <form className="toolbar">
        {groups.length > 0 && (
          <AutoSelect name="g" defaultValue={g} aria-label={t("ad_groups")}>
            <option value="">{t("grp_all")}</option>
            {groups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            {scope === null && <option value="none">{t("grp_none")}</option>}
          </AutoSelect>
        )}
        <input type="search" name="q" placeholder={t("search")} defaultValue={q} aria-label={t("search")} />
      </form>
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("col_name")}</th><th>{t("col_phone")}</th><th>{t("ad_groups")}</th><th>{t("joined")}</th><th>{t("col_status")}</th>
              <th className="num">{t("attempts")}</th><th className="num">{t("best_sc")}</th><th />
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td><b>{s.name}</b></td>
                <td className="mono" style={{ whiteSpace: "nowrap" }}>{formatPhone(s.phone)}</td>
                <td>{s.groupName || <span className="muted">—</span>}</td>
                <td style={{ whiteSpace: "nowrap" }}>{fdate(s.createdAt, locale)}</td>
                <td><SttChip s={s.status} locale={locale} /></td>
                <td className="num">{s.attempts}</td>
                <td className="num mono"><b>{s.best ?? "–"}</b></td>
                <td><Link className="btn sm ghost" href={`/${locale}/admin/students/${s.id}`}>{t("open")}</Link></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="empty">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

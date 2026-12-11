import Link from "next/link";
import { resolveLocale } from "@/lib/locale";
import { fdate } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { matchesQuery, studentRows } from "@/lib/admin-stats";
import { AddStudentForm } from "@/components/admin/controls";
import { SttChip } from "../StatusChip";

export default async function Students({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const q = (await searchParams).q ?? "";
  const rows = (await studentRows()).filter((r) => matchesQuery(q, r.name, r.phone)).reverse();
  return (
    <>
      <div className="ahead"><h2>{t("ad_students")}</h2></div>
      <AddStudentForm locale={locale} />
      <form className="toolbar">
        <input type="search" name="q" placeholder={t("search")} defaultValue={q} aria-label={t("search")} />
      </form>
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("col_name")}</th><th>{t("col_phone")}</th><th>{t("joined")}</th><th>{t("col_status")}</th>
              <th className="num">{t("attempts")}</th><th className="num">{t("best_sc")}</th><th />
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td><b>{s.name}</b></td>
                <td className="mono" style={{ whiteSpace: "nowrap" }}>{formatPhone(s.phone)}</td>
                <td style={{ whiteSpace: "nowrap" }}>{fdate(s.createdAt, locale)}</td>
                <td><SttChip s={s.status} locale={locale} /></td>
                <td className="num">{s.attempts}</td>
                <td className="num mono"><b>{s.best ?? "–"}</b></td>
                <td><Link className="btn sm ghost" href={`/${locale}/admin/students/${s.id}`}>{t("open")}</Link></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="empty">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

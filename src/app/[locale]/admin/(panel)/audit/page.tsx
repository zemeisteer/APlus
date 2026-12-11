import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireAdminRole } from "@/lib/staff";

export default async function Audit({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ who?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireAdminRole(locale);
  const who = (await searchParams).who ?? "";
  const [staff, logs] = await Promise.all([
    db.admin.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.auditLog.findMany({ where: who ? { adminId: who } : {}, orderBy: { createdAt: "desc" }, take: 300, include: { admin: { select: { name: true } } } }),
  ]);
  const fmt = new Intl.DateTimeFormat(locale === "uz" ? "en-GB" : locale, { timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short" });
  return (
    <>
      <div className="ahead"><h2>{t("ad_audit")}</h2></div>
      <p className="muted" style={{ marginTop: 0 }}>{t("aud_hint")}</p>
      <div className="toolbar">
        <Link className="fchip" aria-current={!who} href={`/${locale}/admin/audit`}>{t("res_all")}</Link>
        {staff.map((s) => (
          <Link key={s.id} className="fchip" aria-current={who === s.id} href={`/${locale}/admin/audit?who=${s.id}`}>{s.name}</Link>
        ))}
      </div>
      <div className="tbl-wrap">
        <table className="tight">
          <thead><tr><th>{t("aud_when")}</th><th>{t("aud_who")}</th><th>{t("aud_what")}</th><th>{t("aud_target")}</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="mono" style={{ whiteSpace: "nowrap" }}>{fmt.format(l.createdAt)}</td>
                <td>{l.admin?.name ?? "—"}</td>
                <td className="mono">{l.action}</td>
                <td>{l.target}{l.detail && <span className="muted"> · {l.detail}</span>}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={4} className="empty">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

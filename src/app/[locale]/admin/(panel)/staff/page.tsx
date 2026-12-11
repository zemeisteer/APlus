import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { fdate } from "@/lib/i18n";
import { requireAdminRole } from "@/lib/staff";
import { AddStaffForm, ArmButton, ResetStaffPasswordButton } from "@/components/admin/controls";
import { setStaffActive, setStaffRole } from "@/actions/admin";

export default async function Staff({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireAdminRole(locale);
  const list = await db.admin.findMany({ orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }], include: { _count: { select: { groups: true } } } });
  return (
    <>
      <div className="ahead"><h2>{t("ad_staff")}</h2></div>
      <p className="muted" style={{ marginTop: 0 }}>{t("stf_roles_hint")}</p>
      <AddStaffForm locale={locale} />
      <div className="tbl-wrap">
        <table>
          <thead>
            <tr><th>{t("col_name")}</th><th>{t("stf_email")}</th><th>{t("stf_role")}</th><th className="num">{t("ad_groups")}</th><th>{t("stf_last")}</th><th /></tr>
          </thead>
          <tbody>
            {list.map((a) => {
              const self = a.id === me.id;
              return (
                <tr key={a.id} style={a.active ? undefined : { opacity: 0.55 }}>
                  <td>
                    <b>{a.name}</b>
                    {self && <span className="muted"> ({t("stf_you")})</span>}
                    {!a.active && <span className="chip bad" style={{ marginLeft: 6 }}>{t("stf_off")}</span>}
                  </td>
                  <td className="mono">{a.email}</td>
                  <td>
                    {self ? t(`role_${a.role}`) : (
                      <form action={setStaffRole} className="row">
                        <input type="hidden" name="locale" value={locale} />
                        <input type="hidden" name="id" value={a.id} />
                        <select name="role" defaultValue={a.role} aria-label={t("stf_role")}>
                          <option value="TEACHER">{t("role_TEACHER")}</option>
                          <option value="ADMIN">{t("role_ADMIN")}</option>
                        </select>
                        <button className="btn sm ghost" type="submit">{t("save")}</button>
                      </form>
                    )}
                  </td>
                  <td className="num">{a._count.groups}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{a.lastLoginAt ? fdate(a.lastLoginAt, locale) : "—"}</td>
                  <td>
                    {!self && (
                      <div className="row">
                        <ResetStaffPasswordButton id={a.id} locale={locale} />
                        <ArmButton
                          action={setStaffActive.bind(null, a.id, locale, !a.active)}
                          label={a.active ? t("stf_disable") : t("stf_enable")}
                          locale={locale}
                        />
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

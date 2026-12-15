import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { fdate } from "@/lib/i18n";
import { requireArea, ROLES } from "@/lib/staff";
import { ArmButton, ResetStaffPasswordButton } from "@/components/admin/controls";
import { AddStaffButton, RoleSelect } from "@/components/admin/StaffControls";
import { endStaffSessions, setStaffActive } from "@/actions/admin";
import { resetStaffTotp } from "@/actions/two-factor";

export default async function Staff({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireArea(locale, "staff");
  const list = await db.admin.findMany({ orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }], include: { _count: { select: { groups: true } } } });
  return (
    <>
      <div className="ahead">
        <h2>{t("ad_staff")}</h2>
        <AddStaffButton locale={locale} />
      </div>
      <h3 className="sub">{t("stf_roles_h")}</h3>
      <div className="role-grid">
        {ROLES.map((r) => (
          <div key={r} className="role-card">
            <span className={`role-b r-${r}`}>{t(`role_${r}`)}</span>
            <p>{t(`role_hint_${r}`)}</p>
          </div>
        ))}
      </div>
      <div className="tbl-wrap">
        <table className="rt">
          <thead>
            <tr><th>{t("col_name")}</th><th>{t("stf_email")}</th><th>{t("stf_role")}</th><th className="num">{t("ad_groups")}</th><th>{t("stf_last")}</th><th /></tr>
          </thead>
          <tbody>
            {list.map((a) => {
              const self = a.id === me.id;
              return (
                <tr key={a.id} className={a.active ? undefined : "off"}>
                  <td className="rt-main">
                    <b>{a.name}</b>
                    {self && <span className="muted"> ({t("stf_you")})</span>}
                    {!a.active && <span className="chip bad" style={{ marginLeft: 6 }}>{t("stf_off")}</span>}
                    {a.totpEnabledAt && <span className="chip d-easy" style={{ marginLeft: 6 }}>2FA</span>}
                  </td>
                  <td data-l={t("stf_email")} className="mono">{a.email}</td>
                  <td data-l={t("stf_role")}>
                    {self ? <span className={`role-b r-${a.role}`}>{t(`role_${a.role}`)}</span> : <RoleSelect id={a.id} role={a.role} locale={locale} />}
                  </td>
                  <td data-l={t("ad_groups")} className="num">{a._count.groups}</td>
                  <td data-l={t("stf_last")} className="nowrap">{a.lastLoginAt ? fdate(a.lastLoginAt, locale) : "—"}</td>
                  <td className="rt-act">
                    {!self && (
                      <div className="row">
                        <ResetStaffPasswordButton id={a.id} locale={locale} />
                        {a.totpEnabledAt && (
                          <ArmButton
                            action={resetStaffTotp.bind(null, a.id, locale)}
                            label={t("stf_2fa_reset")}
                            locale={locale}
                            cls="btn sm ghost danger"
                            confirm={`${a.name}: ${t("stf_2fa_reset_q")}`}
                          />
                        )}
                        {a.active && (
                          <ArmButton
                            action={endStaffSessions.bind(null, a.id, locale)}
                            label={t("stf_sign_out")}
                            locale={locale}
                            cls="btn sm ghost"
                            danger={false}
                            confirm={`${a.name}: ${t("stf_sign_out_q")}`}
                          />
                        )}
                        <ArmButton
                          action={setStaffActive.bind(null, a.id, locale, !a.active)}
                          label={a.active ? t("stf_disable") : t("stf_enable")}
                          locale={locale}
                          cls={a.active ? "btn sm ghost danger" : "btn sm ghost"}
                          danger={a.active}
                          confirm={a.active ? `${a.name}: ${t("stf_confirm_disable")}` : `${t("stf_enable")}: ${a.name}?`}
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

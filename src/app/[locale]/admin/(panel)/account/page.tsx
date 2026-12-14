import { requireAdmin } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { ACCESS, type Area } from "@/lib/staff";
import type { DictKey } from "@/lib/i18n/dict";
import type { Locale } from "@/lib/i18n";
import { StaffPasswordForm } from "@/components/admin/controls";
import { ProfileForm } from "@/components/admin/ProfileForm";

const AREA_KEY: Record<Area, DictKey> = {
  overview: "ad_over", activity: "ad_act", applications: "ad_apps", payments: "ad_pay", students: "ad_students",
  groups: "ad_groups", courses: "ad_courses", tests: "ad_tests", questions: "ad_bank", content: "ad_content",
  staff: "ad_staff", audit: "ad_audit", settings: "ad_set", account: "ad_account",
};

const DT: Record<Locale, string> = { uz: "en-GB", en: "en-GB", ru: "ru-RU" };
const when = (d: Date, locale: Locale) =>
  new Intl.DateTimeFormat(DT[locale], { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);

export default async function Account({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireAdmin(locale);
  const ini = me.name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  return (
    <>
      <div className="ahead"><h2>{t("ad_account")}</h2></div>
      {me.mustChangePassword && <div className="note">{t("acc_must")}</div>}
      <div className="acc-grid">
        <section className="panel acc-id">
          <div className="acc-av" aria-hidden="true">{ini}</div>
          <div>
            <h3 style={{ margin: 0 }}>{me.name}</h3>
            <div className="mono muted" style={{ fontSize: 13.5 }}>{me.email}</div>
            <span className={`role-b r-${me.role}`} style={{ marginTop: 8 }}>{t(`role_${me.role}`)}</span>
          </div>
          <dl className="kv" style={{ gridColumn: "1 / -1" }}>
            <dt>{t("acc_last")}</dt>
            <dd>{me.prevLoginAt ? when(me.prevLoginAt, locale) : <span className="muted">{t("acc_first")}</span>}</dd>
            <dt>{t("acc_now")}</dt>
            <dd>{me.lastLoginAt ? when(me.lastLoginAt, locale) : "—"}</dd>
            <dt>{t("acc_since")}</dt>
            <dd>{when(me.createdAt, locale)}</dd>
          </dl>
        </section>
        {!me.mustChangePassword && (
          <section className="panel">
            <h3>{t("acc_profile_h")}</h3>
            <p className="muted" style={{ marginTop: 0 }}>{t("acc_profile_lead")}</p>
            <ProfileForm locale={locale} name={me.name} email={me.email} />
          </section>
        )}
        <section className="panel">
          <h3>{t("acc_h")}</h3>
          <p className="muted" style={{ marginTop: 0 }}>{t("acc_pw_lead")}</p>
          <StaffPasswordForm locale={locale} must={false} />
        </section>
        <section className="panel">
          <h3>{t("acc_access_h")}</h3>
          <p className="muted" style={{ marginTop: 0 }}>{t(`role_hint_${me.role}`)}</p>
          <div className="chips">
            {ACCESS[me.role].map((a) => <span key={a} className="chip">{t(AREA_KEY[a])}</span>)}
          </div>
        </section>
      </div>
    </>
  );
}

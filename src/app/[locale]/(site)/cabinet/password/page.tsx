import { requireStudent } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { formatPhone } from "@/lib/phone";
import { fdate } from "@/lib/i18n";
import { DeleteAccountForm, PasswordForm } from "@/components/student/AuthForms";
import { EmailForm } from "@/components/EmailCodeForms";

export default async function PasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const s = await requireStudent(locale);
  const initials = s.name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return (
    <div className="wrap">
      <div className="page-head"><h2>{t("acc_settings")}</h2></div>
      <div className="acc-cols" style={{ marginBottom: 70 }}>
        <div className="stack">
          <section className="panel">
            <div className="profile-card">
              <span className="cab-av">{initials || "?"}</span>
              <div>
                <h3 style={{ margin: 0 }}>{s.name}</h3>
                <div className="muted mono" style={{ fontSize: 14 }}>{formatPhone(s.phone)}</div>
              </div>
            </div>
            <dl className="facts" style={{ marginTop: 16 }}>
              <dt>{t("cab_since")}</dt><dd>{fdate(s.createdAt, locale)}</dd>
              <dt>{t("cab_target")}</dt><dd>{s.targetScore}</dd>
              <dt>Email</dt><dd>{s.emailVerifiedAt && s.email ? s.email : "—"}</dd>
            </dl>
          </section>
          <section className="panel">
            <h3>{t("pw_change_h")}</h3>
            <PasswordForm locale={locale} must={s.mustChangePassword} />
          </section>
        </div>
        <div className="stack">
          {!s.mustChangePassword && (
            <section className="panel">
              <h3>{t("em_h")}</h3>
              <EmailForm locale={locale} current={s.emailVerifiedAt ? s.email : null} />
            </section>
          )}
          <section className="panel danger-zone">
            <h3>{t("del_h")}</h3>
            <DeleteAccountForm locale={locale} />
          </section>
        </div>
      </div>
    </div>
  );
}

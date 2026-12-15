import { requireStudent } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { DeleteAccountForm, PasswordForm } from "@/components/student/AuthForms";
import { EmailForm } from "@/components/EmailCodeForms";
import Link from "next/link";

export default async function PasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const s = await requireStudent(locale);
  return (
    <div className="wrap">
      <div className="page-head">
        <div className="ahead" style={{ margin: 0 }}>
          <h2>{t("acc_settings")}</h2>
          <Link className="btn ghost sm" href={`/${locale}/cabinet`}>{t("r_back")}</Link>
        </div>
      </div>
      <div style={{ margin: "26px 0 70px", display: "grid", gap: 22 }}>
        <section>
          <h3>{t("pw_change_h")}</h3>
          <PasswordForm locale={locale} must={s.mustChangePassword} />
        </section>
        {!s.mustChangePassword && (
          <section className="panel" style={{ maxWidth: 520 }}>
            <h3>{t("em_h")}</h3>
            <EmailForm locale={locale} current={s.emailVerifiedAt ? s.email : null} />
          </section>
        )}
        <section className="panel danger-zone" style={{ maxWidth: 520 }}>
          <h3>{t("del_h")}</h3>
          <DeleteAccountForm locale={locale} />
        </section>
      </div>
    </div>
  );
}

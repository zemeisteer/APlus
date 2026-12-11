import { requireStudent } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { PasswordForm } from "@/components/student/AuthForms";
import Link from "next/link";

export default async function PasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const s = await requireStudent(locale);
  return (
    <div className="wrap">
      <div className="page-head">
        <div className="ahead" style={{ margin: 0 }}>
          <h2>{t("pw_change_h")}</h2>
          <Link className="btn ghost sm" href={`/${locale}/cabinet`}>{t("r_back")}</Link>
        </div>
      </div>
      <div style={{ margin: "26px 0 70px" }}>
        <PasswordForm locale={locale} must={s.mustChangePassword} />
      </div>
    </div>
  );
}

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { getSettings } from "@/lib/settings";
import { ACCESS, can } from "@/lib/staff";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await resolveLocale(params);
  const a = await requireAdmin(locale);
  // A temporary password must be replaced before anything else.
  if (a.mustChangePassword && !(await headers()).get("x-pathname")?.endsWith("/admin/account")) redirect(`/${locale}/admin/account`);
  const [apps, pay, s] = await Promise.all([
    can(a, "applications") ? db.application.count({ where: { status: "NEW" } }) : 0,
    can(a, "payments") ? db.payment.count({ where: { status: "REVIEW" } }) : 0,
    getSettings(),
  ]);
  return (
    <AdminShell
      locale={locale}
      me={{ name: a.name, email: a.email, role: a.role }}
      areas={[...ACCESS[a.role]]}
      counts={{ apps, pay }}
      siteName={s.name}
      logoId={s.logoId}
      locked={a.mustChangePassword}
    >
      {children}
    </AdminShell>
  );
}

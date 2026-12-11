import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await resolveLocale(params);
  const a = await requireAdmin(locale);
  // A temporary password must be replaced before anything else.
  if (a.mustChangePassword && !(await headers()).get("x-pathname")?.endsWith("/admin/account")) redirect(`/${locale}/admin/account`);
  const isAdmin = a.role === "ADMIN";
  const [newApps, toReview] = isAdmin
    ? await Promise.all([db.application.count({ where: { status: "NEW" } }), db.payment.count({ where: { status: "REVIEW" } })])
    : [0, 0];
  return (
    <div className="wrap">
      <div className="admin">
        {a.mustChangePassword ? <div /> : <AdminNav locale={locale} newApps={newApps} toReview={toReview} isAdmin={isAdmin} name={a.name} />}
        <div>{children}</div>
      </div>
    </div>
  );
}

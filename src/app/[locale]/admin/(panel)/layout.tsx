import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await resolveLocale(params);
  await requireAdmin(locale);
  const newApps = await db.application.count({ where: { status: "NEW" } });
  return (
    <div className="wrap">
      <div className="admin">
        <AdminNav locale={locale} newApps={newApps} />
        <div>{children}</div>
      </div>
    </div>
  );
}

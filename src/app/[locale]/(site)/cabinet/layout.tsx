import { requireStudent } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { formatPhone } from "@/lib/phone";
import { CabinetShell } from "@/components/student/CabinetShell";
import { logoutStudent } from "@/actions/student";

/** The student area: its own side menu next to the page (hidden while a test runs). */
export default async function CabinetLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await resolveLocale(params);
  const s = await requireStudent(locale);
  return (
    <CabinetShell locale={locale} name={s.name} phone={formatPhone(s.phone)} logout={logoutStudent}>
      {children}
    </CabinetShell>
  );
}

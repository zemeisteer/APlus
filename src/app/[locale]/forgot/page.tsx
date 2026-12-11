import { resolveLocale } from "@/lib/locale";
import { getT, isLocale } from "@/lib/i18n";
import { ForgotForm } from "@/components/EmailCodeForms";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("fg_h"), robots: { index: false } };
}

export default async function Forgot({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ kind?: string }> }) {
  const { locale } = await resolveLocale(params);
  const kind = (await searchParams).kind === "staff" ? "staff" : "student";
  return (
    <div className="wrap" style={{ padding: "40px 0 70px" }}>
      <ForgotForm locale={locale} kind={kind} />
    </div>
  );
}

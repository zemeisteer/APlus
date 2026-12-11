import { notFound } from "next/navigation";
import { getT, isLocale, type Locale } from "./i18n";

/** Resolve the [locale] route param or 404. */
export async function resolveLocale(params: Promise<{ locale: string }>): Promise<{ locale: Locale; t: ReturnType<typeof getT> }> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return { locale, t: getT(locale) };
}

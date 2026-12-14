import type { Metadata } from "next";
import { connection } from "next/server";
import { Unbounded, Onest, JetBrains_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import "../globals.css";
import { isLocale, LOCALES, getT } from "@/lib/i18n";
import { DEFAULT_SETTINGS, getSettings } from "@/lib/settings";

// Every subset (Cyrillic included) is in the CSS and loads when a page needs it; only Latin is preloaded,
// and the small monospace labels are not preloaded at all.
const display = Unbounded({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-display" });
const body = Onest({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-mono", preload: false });

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const s = await getSettings();
  const t = getT(isLocale(locale) ? locale : "uz");
  return {
    metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
    title: { default: `${s.name} · SAT`, template: `%s · ${s.name}` },
    description: t("hero_lead"),
    alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) },
    ...(s.logoId ? { icons: { icon: `/api/assets/${s.logoId}`, apple: `/api/assets/${s.logoId}` } } : {}),
  };
}

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** Brand colours from settings, as CSS variables. The dark colour only applies to the light theme. */
function brandCss(accent: string, ink: string) {
  let css = "";
  if (HEX.test(accent) && accent.toUpperCase() !== DEFAULT_SETTINGS.accentColor) {
    css += `:root,:root:not([data-theme="light"]){--accent:${accent}}`;
  }
  if (HEX.test(ink) && ink.toUpperCase() !== DEFAULT_SETTINGS.inkColor) {
    css += `:root[data-theme="light"]{--ink:${ink};--sheet-shadow:${ink}}@media not (prefers-color-scheme:dark){:root{--ink:${ink};--sheet-shadow:${ink}}}`;
  }
  return css;
}

export default async function RootLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  await connection();
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const s = await getSettings();
  const brand = brandCss(s.accentColor, s.inkColor);
  // The public site (header, footer) and the admin panel (its own shell) add their chrome in their own layouts.
  return (
    <html lang={locale} className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        {brand && <style>{brand}</style>}
        {children}
      </body>
    </html>
  );
}

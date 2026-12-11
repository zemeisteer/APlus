import type { Metadata } from "next";
import { connection } from "next/server";
import { Unbounded, Onest, JetBrains_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import "katex/dist/katex.min.css";
import "../globals.css";
import { isLocale, LOCALES, getT, L } from "@/lib/i18n";
import { DEFAULT_SETTINGS, getSettings } from "@/lib/settings";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

const display = Unbounded({ subsets: ["latin", "cyrillic"], weight: ["500", "600", "700"], variable: "--font-display" });
const body = Onest({ subsets: ["latin", "cyrillic"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin", "cyrillic"], weight: ["400", "600", "700"], variable: "--font-mono" });

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const s = await getSettings();
  const t = getT(isLocale(locale) ? locale : "uz");
  return {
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
  const t = getT(locale);
  const ann = s.showAnnounce ? L(s.announce, locale) : "";
  const brand = brandCss(s.accentColor, s.inkColor);
  return (
    <html lang={locale} className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        {brand && <style>{brand}</style>}
        {ann && (
          <div className="announce">
            <div className="wrap">
              <span className="tag">{t("news")}</span>
              <span>{ann}</span>
            </div>
          </div>
        )}
        <Header locale={locale} name={s.name} logoId={s.logoId} />
        <main>{children}</main>
        <Footer locale={locale} settings={s} />
      </body>
    </html>
  );
}

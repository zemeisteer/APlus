import type { Metadata } from "next";
import { connection } from "next/server";
import { Unbounded, Onest, JetBrains_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import "katex/dist/katex.min.css";
import "../globals.css";
import { isLocale, LOCALES, getT, L } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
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
  };
}

export default async function RootLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  await connection();
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const s = await getSettings();
  const t = getT(locale);
  const ann = s.showAnnounce ? L(s.announce, locale) : "";
  return (
    <html lang={locale} className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        {ann && (
          <div className="announce">
            <div className="wrap">
              <span className="tag">{t("news")}</span>
              <span>{ann}</span>
            </div>
          </div>
        )}
        <Header locale={locale} name={s.name} />
        <main>{children}</main>
        <Footer locale={locale} settings={s} />
      </body>
    </html>
  );
}

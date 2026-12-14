import { getT, L } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { resolveLocale } from "@/lib/locale";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

/** Public site chrome: announcement bar, header and footer. The admin panel has its own shell. */
export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await resolveLocale(params);
  const s = await getSettings();
  const t = getT(locale);
  const ann = s.showAnnounce ? L(s.announce, locale) : "";
  return (
    <>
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
    </>
  );
}

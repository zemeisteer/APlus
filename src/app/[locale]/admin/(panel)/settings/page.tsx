import { resolveLocale } from "@/lib/locale";
import { requireAdminRole } from "@/lib/staff";
import { getSettings } from "@/lib/settings";
import { LOCALES, type LText } from "@/lib/i18n";
import { saveSettings } from "@/actions/admin";
import { SavedNote } from "@/components/admin/controls";

export default async function Settings({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireAdminRole(locale);
  const s = await getSettings();
  const addr = s.address as LText;
  const ann = s.announce as LText;
  return (
    <>
      <div className="ahead"><h2>{t("ad_set")}</h2></div>
      <SavedNote show={!!(await searchParams).saved} locale={locale} />
      <form className="panel" action={saveSettings}>
        <input type="hidden" name="locale" value={locale} />
        <div className="form-grid">
          <div className="field"><label htmlFor="s-name">{t("s_name")}</label><input id="s-name" name="name" type="text" defaultValue={s.name} /></div>
          <div className="field"><label htmlFor="s-phone">{t("f_phone")}</label><input id="s-phone" name="phone" type="text" defaultValue={s.phone} /></div>
          <div className="field full"><label htmlFor="s-hours">{t("s_hours")}</label><input id="s-hours" name="hours" type="text" defaultValue={s.hours} /></div>
          {LOCALES.map((l) => (
            <div className="field full" key={`a${l}`}>
              <label htmlFor={`s-ad-${l}`}>{t("s_addr", l.toUpperCase())}</label>
              <input id={`s-ad-${l}`} name={`addr_${l}`} type="text" defaultValue={addr[l] ?? ""} />
            </div>
          ))}
          {LOCALES.map((l) => (
            <div className="field full" key={`n${l}`}>
              <label htmlFor={`s-an-${l}`}>{t("s_ann", l.toUpperCase())}</label>
              <input id={`s-an-${l}`} name={`ann_${l}`} type="text" defaultValue={ann[l] ?? ""} />
            </div>
          ))}
          <div className="field full"><label className="row" style={{ gap: 10 }}><input type="checkbox" name="show" defaultChecked={s.showAnnounce} /> {t("s_show")}</label></div>
          <div className="full"><button className="btn accent" type="submit">{t("save")}</button></div>
        </div>
      </form>
    </>
  );
}

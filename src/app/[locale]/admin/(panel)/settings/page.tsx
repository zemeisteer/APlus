import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { getSettings } from "@/lib/settings";
import { LOCALES, type LText } from "@/lib/i18n";
import { saveSettings } from "@/actions/admin";
import { SavedNote } from "@/components/admin/controls";
import { clickEnabled, formatCard, paymeEnabled } from "@/lib/pay/config";
import { telegramConfigured } from "@/lib/telegram";
import { mailConfigured } from "@/lib/mailer";

export default async function Settings({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ saved?: string; err?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireArea(locale, "settings");
  const s = await getSettings();
  const sp = await searchParams;
  const addr = s.address as LText;
  const ann = s.announce as LText;
  const note = (s.payNote ?? {}) as Record<string, string>;
  const integr: [string, boolean][] = [
    ["Click", clickEnabled()],
    ["Payme", paymeEnabled()],
    ["Telegram", telegramConfigured()],
    ["Email (SMTP)", mailConfigured()],
    ["Desmos", !!process.env.DESMOS_API_KEY],
  ];
  return (
    <>
      <div className="ahead"><h2>{t("ad_set")}</h2></div>
      <SavedNote show={!!sp.saved} locale={locale} />
      {sp.err && <div className="err" role="alert" style={{ marginBottom: 16 }}>{t(sp.err === "logo" ? "err_logo" : "err_color")}</div>}
      <form className="settings" action={saveSettings}>
        <input type="hidden" name="locale" value={locale} />
        <section className="panel">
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
          </div>
        </section>

        <section className="panel">
          <h3>{t("set_brand_h")}</h3>
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="s-logo">{t("set_logo")}</label>
              {s.logoId && (
                <div className="row" style={{ gap: 14, marginBottom: 8 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/assets/${s.logoId}`} alt="" className="logo-prev" />
                  <label className="row" style={{ gap: 8 }}><input type="checkbox" name="logo_rm" /> {t("set_logo_rm")}</label>
                </div>
              )}
              <input id="s-logo" name="logo" type="file" accept="image/png,image/webp,image/jpeg" />
              <span className="muted" style={{ fontSize: 13 }}>{t("set_logo_hint")}</span>
            </div>
            <div className="field">
              <label htmlFor="s-acc">{t("set_accent")}</label>
              <div className="row" style={{ gap: 8 }}><input id="s-acc" name="accent" type="color" defaultValue={s.accentColor} className="swatch" /><code>{s.accentColor}</code></div>
            </div>
            <div className="field">
              <label htmlFor="s-ink">{t("set_ink")}</label>
              <div className="row" style={{ gap: 8 }}><input id="s-ink" name="ink" type="color" defaultValue={s.inkColor} className="swatch" /><code>{s.inkColor}</code></div>
            </div>
            <div className="field full"><label className="row" style={{ gap: 10 }}><input type="checkbox" name="reset_colors" /> {t("set_color_reset")}</label></div>
          </div>
        </section>

        <section className="panel">
          <h3>{t("set_pay_h")}</h3>
          <p className="muted" style={{ marginTop: -4 }}>{t("set_pay_hint")}</p>
          <div className="form-grid">
            <div className="field"><label htmlFor="s-card">{t("set_card")}</label><input id="s-card" name="card" type="text" inputMode="numeric" autoComplete="off" placeholder="8600 0000 0000 0000" defaultValue={formatCard(s.payCard)} /></div>
            <div className="field"><label htmlFor="s-ch">{t("set_card_holder")}</label><input id="s-ch" name="card_holder" type="text" defaultValue={s.payCardHolder} /></div>
            <div className="field full"><label htmlFor="s-cb">{t("set_card_bank")}</label><input id="s-cb" name="card_bank" type="text" placeholder="Uzcard / Humo" defaultValue={s.payCardBank} /></div>
            {LOCALES.map((l) => (
              <div className="field full" key={`p${l}`}>
                <label htmlFor={`s-pn-${l}`}>{t("set_pay_note", l.toUpperCase())}</label>
                <input id={`s-pn-${l}`} name={`paynote_${l}`} type="text" maxLength={400} defaultValue={note[l] ?? ""} />
              </div>
            ))}
          </div>
        </section>

        <div><button className="btn accent" type="submit">{t("save")}</button></div>
      </form>

      <section className="panel" style={{ marginTop: 22 }}>
        <h3>{t("set_integr_h")}</h3>
        <p className="muted" style={{ marginTop: -4 }}>{t("set_integr_hint")}</p>
        <ul className="integr">
          {integr.map(([name, on]) => (
            <li key={name}><span>{name}</span><span className={`chip ${on ? "good" : ""}`}>{t(on ? "int_on" : "int_off")}</span></li>
          ))}
        </ul>
      </section>
    </>
  );
}

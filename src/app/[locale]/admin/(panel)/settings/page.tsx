import Link from "next/link";
import { loadKeys } from "@/lib/keys";
import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { getSettings } from "@/lib/settings";
import { type LText } from "@/lib/i18n";
import { aiEnabled, aiModel } from "@/lib/ai";
import { LangFields, TranslateBar } from "@/components/admin/LangFields";
import { Tabs } from "@/components/admin/Tabs";
import { saveSettings } from "@/actions/admin";
import { SavedNote } from "@/components/admin/controls";
import { clickEnabled, formatCard, paymeEnabled } from "@/lib/pay/config";
import { telegramConfigured } from "@/lib/telegram";
import { mailConfigured } from "@/lib/mailer";
import { key } from "@/lib/keys";

export default async function Settings({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ saved?: string; err?: string; tab?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireArea(locale, "settings");
  await loadKeys(true);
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
    ["Desmos", !!key("DESMOS_API_KEY")],
    [`AI (${aiModel()})`, aiEnabled()],
  ];
  const ai = aiEnabled();
  return (
    <>
      <div className="ahead"><h2>{t("ad_set")}</h2></div>
      <SavedNote show={!!sp.saved} locale={locale} />
      {sp.err && <div className="err" role="alert" style={{ marginBottom: 16 }}>{t(sp.err === "logo" ? "err_logo" : "err_color")}</div>}
      <form className="settings" action={saveSettings}>
        <input type="hidden" name="locale" value={locale} />
        <Tabs
          label={t("ad_set")}
          initial={sp.tab}
          tabs={[
            {
              id: "general",
              label: t("set_tab_general"),
              body: (
                <section className="panel">
                  <p className="muted" style={{ marginTop: 0 }}>{t("set_general_lead")}</p>
                  <div className="form-grid">
                    <div className="field full"><label htmlFor="s-name">{t("s_name")}</label><input id="s-name" name="name" type="text" defaultValue={s.name} /></div>
                  </div>
                </section>
              ),
            },
            {
              id: "contact",
              label: t("set_tab_contact"),
              body: (
                <section className="panel">
                  <p className="muted" style={{ marginTop: 0 }}>{t("set_contact_lead")}</p>
                  <div className="form-grid">
                    <div className="field"><label htmlFor="s-phone">{t("f_phone")}</label><input id="s-phone" name="phone" type="text" defaultValue={s.phone} /></div>
                    <div className="field"><label htmlFor="s-hours">{t("s_hours")}</label><input id="s-hours" name="hours" type="text" defaultValue={s.hours} /></div>
                    <div className="field full"><LangFields prefix="addr" id="s-ad" label={t("set_address")} values={addr} locale={locale} ai={ai} maxLength={200} /></div>
                  </div>
                </section>
              ),
            },
            {
              id: "announce",
              label: t("set_tab_announce"),
              body: (
                <section className="panel">
                  <p className="muted" style={{ marginTop: 0 }}>{t("set_announce_lead")}</p>
                  <div className="form-grid">
                    <div className="field full"><LangFields prefix="ann" id="s-an" label={t("set_announce")} values={ann} locale={locale} ai={ai} maxLength={300} /></div>
                    <div className="field full"><label className="row" style={{ gap: 10 }}><input type="checkbox" name="show" defaultChecked={s.showAnnounce} /> {t("s_show")}</label></div>
                  </div>
                </section>
              ),
            },
            {
              id: "brand",
              label: t("set_tab_brand"),
              body: (
                <section className="panel">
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
              ),
            },
            {
              id: "pay",
              label: t("set_tab_pay"),
              body: (
                <section className="panel">
                  <p className="muted" style={{ marginTop: 0 }}>{t("set_pay_hint")}</p>
                  <div className="form-grid">
                    <div className="field"><label htmlFor="s-card">{t("set_card")}</label><input id="s-card" name="card" type="text" inputMode="numeric" autoComplete="off" placeholder="8600 0000 0000 0000" defaultValue={formatCard(s.payCard)} /></div>
                    <div className="field"><label htmlFor="s-ch">{t("set_card_holder")}</label><input id="s-ch" name="card_holder" type="text" defaultValue={s.payCardHolder} /></div>
                    <div className="field full"><label htmlFor="s-cb">{t("set_card_bank")}</label><input id="s-cb" name="card_bank" type="text" placeholder="Uzcard / Humo" defaultValue={s.payCardBank} /></div>
                    <div className="field full"><LangFields prefix="paynote" id="s-pn" label={t("set_paynote")} values={note} locale={locale} ai={ai} maxLength={400} /></div>
                  </div>
                </section>
              ),
            },
            {
              id: "integr",
              label: t("set_tab_integr"),
              body: (
                <section className="panel">
                  <p className="muted" style={{ marginTop: 0 }}>{t("set_integr_hint")}</p>
                  <ul className="integr">
                    {integr.map(([name, on]) => (
                      <li key={name}><span>{name}</span><span className={`chip ${on ? "good" : ""}`}>{t(on ? "int_on" : "int_off")}</span></li>
                    ))}
                  </ul>
                  <Link className="btn accent" style={{ marginTop: 14 }} href={`/${locale}/admin/settings/keys`}>{t("key_manage")}</Link>
                </section>
              ),
            },
          ]}
        />
        <TranslateBar locale={locale} ai={ai} />
        <div className="save-bar"><button className="btn accent" type="submit">{t("save")}</button></div>
      </form>
    </>
  );
}

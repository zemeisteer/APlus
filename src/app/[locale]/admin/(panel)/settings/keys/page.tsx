import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireAdminRole } from "@/lib/staff";
import { KEY_GROUPS, PLAIN_KEYS, isKeyName, keySource, loadKeys, maskKey, openKey, type KeyName } from "@/lib/keys";
import { KeyRow } from "@/components/admin/KeyRow";

const when = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

const TITLES: Record<keyof typeof KEY_GROUPS, string> = {
  ai: "AI (Claude)", click: "Click", payme: "Payme", telegram: "Telegram", smtp: "Email (SMTP)", desmos: "Desmos",
};

/** Integration keys: administrators with 2FA only. Secrets are never shown, only their last 4 characters. */
export default async function Keys({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireAdminRole(locale);
  await loadKeys(true);
  const rows = await db.integrationKey.findMany();
  const byName = new Map(rows.filter((r) => isKeyName(r.name)).map((r) => [r.name as KeyName, r]));
  const has2fa = !!(me.totpEnabledAt && me.totpSecret);
  const shownFor = (name: KeyName): string => {
    const r = byName.get(name);
    if (r) {
      if (PLAIN_KEYS.includes(name)) return openKey(name, r.value) ?? "";
      return `••••${r.last4}`;
    }
    const env = process.env[name];
    return env ? maskKey(name, env) : "";
  };
  return (
    <>
      <div className="ahead">
        <div>
          <Link className="btn sm text" href={`/${locale}/admin/settings?tab=integr`}>← {t("ad_set")}</Link>
          <h2>{t("key_h")}</h2>
        </div>
      </div>
      <div className="note" style={{ marginBottom: 16 }}>{t("key_lead")}</div>
      {!has2fa && (
        <div className="err" role="alert" style={{ marginBottom: 16 }}>
          {t("key_need_2fa")} <Link href={`/${locale}/admin/account`}>{t("key_go_2fa")}</Link>
        </div>
      )}
      <div className="keygrid">
        {(Object.keys(KEY_GROUPS) as (keyof typeof KEY_GROUPS)[]).map((g) => (
          <section key={g} className="panel">
            <h3 style={{ marginTop: 0 }}>{TITLES[g]}</h3>
            <ul className="keylist">
              {KEY_GROUPS[g].map((name) => {
                const r = byName.get(name);
                return (
                  <KeyRow
                    key={name}
                    locale={locale}
                    name={name}
                    shown={shownFor(name)}
                    source={keySource(name)}
                    plain={PLAIN_KEYS.includes(name)}
                    can={has2fa}
                    updated={r ? `${when(r.updatedAt)} · ${r.updatedBy}` : ""}
                  />
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

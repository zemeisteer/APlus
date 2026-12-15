import { resolveLocale } from "@/lib/locale";
import { getSettings } from "@/lib/settings";
import { isLocale } from "@/lib/i18n";
import { PRIVACY, PRIVACY_UPDATED } from "@/lib/i18n/privacy";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: PRIVACY[isLocale(locale) ? locale : "uz"].title };
}

export default async function Privacy({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await resolveLocale(params);
  const p = PRIVACY[locale];
  const s = await getSettings();
  return (
    <div className="wrap">
      <div className="page-head">
        <h2>{p.title}</h2>
        <p>{p.lead}</p>
      </div>
      <article className="prose" style={{ margin: "26px 0 70px" }}>
        {p.sections.map((x) => (
          <section key={x.h}>
            <h3>{x.h}</h3>
            {x.p?.map((t) => <p key={t}>{t}</p>)}
            {x.li && <ul>{x.li.map((t) => <li key={t}>{t}</li>)}</ul>}
          </section>
        ))}
        <p><b>{s.name}</b> · {s.phone}</p>
        <p className="muted">{p.updated}: {PRIVACY_UPDATED}</p>
      </article>
    </div>
  );
}

"use client";
import { useRef, useState, useTransition } from "react";
import { getT, LOCALES, type Locale } from "@/lib/i18n";
import { translateFields } from "@/actions/ai";
import { toast } from "./feedback";

type Vals = Partial<Record<Locale, string>>;
const NAME: Record<Locale, string> = { uz: "O‘zbekcha", en: "English", ru: "Русский" };

/** Writes translations into the other inputs of every multilingual field in `root` (or just `only`). */
async function runTranslate(root: HTMLElement, locale: Locale, only?: HTMLElement) {
  const t = getT(locale);
  const boxes = only ? [only] : Array.from(root.querySelectorAll<HTMLElement>(".lf[data-prefix]"));
  const byFrom = new Map<Locale, { box: HTMLElement; prefix: string }[]>();
  const texts = new Map<Locale, Record<string, string>>();
  for (const box of boxes) {
    const from = box.dataset.from as Locale;
    const prefix = box.dataset.prefix!;
    const src = box.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${prefix}_${from}"]`);
    if (!src?.value.trim()) continue;
    if (!byFrom.has(from)) { byFrom.set(from, []); texts.set(from, {}); }
    byFrom.get(from)!.push({ box, prefix });
    texts.get(from)![prefix] = src.value;
  }
  if (!byFrom.size) { toast(t("tr_empty"), "err"); return false; }
  for (const [from, list] of byFrom) {
    const r = await translateFields(texts.get(from)!, from);
    if (r.error || !r.result) { toast(r.error === "off" ? t("tr_off") : t("tr_fail"), "err"); return false; }
    for (const { box, prefix } of list) {
      for (const l of LOCALES) {
        if (l === from) continue;
        const el = box.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${prefix}_${l}"]`);
        const v = r.result[prefix]?.[l];
        if (el && v) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }
      }
      box.querySelector("details")?.setAttribute("open", "");
    }
  }
  toast(t("tr_done"));
  return true;
}

/**
 * One multilingual text (name, description, title...): type it in one language, press Translate to fill
 * the other two, then check them in the folded section before saving. Inputs are named `${prefix}_${lang}`.
 */
export function LangFields({
  prefix, label, values, locale, ai, multiline, required, rows = 3, maxLength, id,
}: {
  prefix: string; label: string; values: Vals; locale: Locale; ai: boolean; multiline?: boolean; required?: boolean;
  rows?: number; maxLength?: number; id?: string;
}) {
  const t = getT(locale);
  const start: Locale = values[locale] ? locale : (LOCALES.find((l) => values[l]) ?? locale);
  const [from, setFrom] = useState<Locale>(start);
  const [filled, setFilled] = useState<Record<Locale, boolean>>(() => Object.fromEntries(LOCALES.map((l) => [l, !!values[l]?.trim()])) as Record<Locale, boolean>);
  const [busy, go] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const others = LOCALES.filter((l) => l !== from);
  const missing = others.filter((l) => !filled[l]);
  const base = id ?? `lf-${prefix}`;
  const input = (l: Locale, main: boolean) => {
    const common = {
      id: `${base}-${l}`,
      name: `${prefix}_${l}`,
      defaultValue: values[l] ?? "",
      maxLength,
      required: main && required,
      lang: l,
      onInput: (e: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const v = !!e.currentTarget.value.trim();
        setFilled((f) => (f[l] === v ? f : { ...f, [l]: v }));
      },
    };
    return multiline ? <textarea {...common} rows={rows} /> : <input type="text" {...common} />;
  };
  return (
    <div className={`lf${multiline ? " multi" : ""}`} ref={box} data-prefix={prefix} data-from={from}>
      <div className="lf-top">
        <label htmlFor={`${base}-${from}`}>{label}{required && " *"}</label>
        <div className="lf-langs" role="group" aria-label={t("lang_enter")}>
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={l === from}
              className={!filled[l] ? "miss" : undefined}
              title={`${NAME[l]}${!filled[l] ? ` — ${t("lang_missing")}` : ""}`}
              onClick={() => setFrom(l)}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {/* All three inputs stay in the form; only the order and folding change. */}
      <div className="lf-main">{LOCALES.map((l) => (l === from ? <div key={l}>{input(l, true)}</div> : null))}</div>
      <div className="lf-act">
        {ai ? (
          <button
            type="button"
            className="btn sm ghost"
            disabled={busy}
            onClick={() => go(async () => { if (box.current) await runTranslate(box.current, locale, box.current); })}
          >
            {busy ? t("tr_busy") : `↻ ${t("tr_btn")} → ${others.map((l) => l.toUpperCase()).join(", ")}`}
          </button>
        ) : null}
        {missing.length > 0 && <span className="hint">{missing.map((l) => l.toUpperCase()).join(", ")}: {t("lang_missing")}</span>}
      </div>
      <details>
        <summary>{t("lang_others")}: {others.map((l) => NAME[l]).join(", ")}</summary>
        {others.map((l) => (
          <div className="field" key={l}>
            <label htmlFor={`${base}-${l}`}>{NAME[l]}</label>
            {input(l, false)}
          </div>
        ))}
      </details>
    </div>
  );
}

/** "Translate all fields" for a whole form, plus a note when the AI key is missing. */
export function TranslateBar({ locale, ai }: { locale: Locale; ai: boolean }) {
  const t = getT(locale);
  const [busy, go] = useTransition();
  const me = useRef<HTMLDivElement>(null);
  return (
    <div className="lf-bar" ref={me}>
      {ai ? (
        <>
          <span>{t("lf_bar_hint")}</span>
          <button
            type="button"
            className="btn sm"
            disabled={busy}
            onClick={() => go(async () => { const form = me.current?.closest("form"); if (form) await runTranslate(form, locale); })}
          >
            {busy ? t("tr_busy") : `↻ ${t("tr_all_btn")}`}
          </button>
        </>
      ) : (
        <span className="muted">{t("tr_off")}</span>
      )}
    </div>
  );
}

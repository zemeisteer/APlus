import { DICT, type DictKey } from "./dict";

export const LOCALES = ["uz", "en", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "uz";
const IDX: Record<Locale, 0 | 1 | 2> = { uz: 0, en: 1, ru: 2 };
export const DATE_LOCALE: Record<Locale, string> = { uz: "uz-Latn-UZ", en: "en-GB", ru: "ru-RU" };

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

export type TFn = (key: DictKey, ...args: (string | number)[]) => string;

export function getT(locale: Locale): TFn {
  return (key, ...args) => {
    const v = DICT[key];
    if (!v) return key;
    let s: string = v[IDX[locale]];
    args.forEach((x, i) => {
      s = s.split("{" + i + "}").join(String(x));
    });
    return s;
  };
}

/** Localized JSON text: {uz, en, ru} with fallbacks. */
export type LText = Partial<Record<Locale, string>>;
export function L(obj: unknown, locale: Locale): string {
  if (!obj || typeof obj !== "object") return typeof obj === "string" ? obj : "";
  const o = obj as LText;
  return o[locale] || o.en || o.uz || o.ru || "";
}

const DAYS: Record<Locale, string[]> = {
  uz: ["Yak", "Du", "Se", "Chor", "Pay", "Ju", "Sha"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  ru: ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"],
};
export const dayNames = (locale: Locale) => DAYS[locale];

/** Uzbek month names, Latin script, so we never depend on the runtime's ICU data for uz. */
const UZ_MONTHS = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];

// Building an Intl formatter is slow (the cabinet heatmap formats 365 dates per page), so each is made once.
const FMT = new Map<string, Intl.DateTimeFormat>();
function fmt(locale: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(opts);
  let f = FMT.get(key);
  if (!f) FMT.set(key, (f = new Intl.DateTimeFormat(locale, opts)));
  return f;
}

export function fdate(d: Date | string | number, locale: Locale, tz = "Asia/Tashkent"): string {
  const date = new Date(d);
  if (locale === "uz") {
    const p = fmt("en-GB", { timeZone: tz, day: "2-digit", month: "numeric", year: "numeric" }).formatToParts(date);
    const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
    return `${get("day")}-${UZ_MONTHS[Number(get("month")) - 1]}, ${get("year")}`;
  }
  return fmt(DATE_LOCALE[locale], { timeZone: tz, day: "2-digit", month: "short", year: "numeric" }).format(date);
}

export function monthShort(d: Date, locale: Locale): string {
  if (locale === "uz") return UZ_MONTHS[d.getUTCMonth()];
  return fmt(DATE_LOCALE[locale], { month: "short", timeZone: "UTC" }).format(d);
}

export function money(n: number, locale: Locale): string {
  const s = Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return s + " " + getT(locale)("cur");
}

export function schedule(days: number[], time: string, locale: Locale): string {
  const D = DAYS[locale];
  return days
    .slice()
    .sort((a, b) => (a || 7) - (b || 7))
    .map((i) => D[i])
    .join(" · ") + " · " + time;
}

export const mmss = (s: number) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");

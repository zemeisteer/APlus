import { dayNames, type Locale } from "./i18n";

/** Weekdays Monday first, as the week is read in Uzbekistan. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const validTime = (s: string) => TIME.test(s);

/** Weekday numbers (0 = Sunday) from form checkboxes, de-duplicated and Monday-first. */
export function parseDays(raw: unknown[]): number[] {
  const set = new Set(raw.map((x) => Number(x)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6));
  return WEEK.filter((d) => set.has(d));
}

/** "Du/Chor/Ju 17:00–18:30"; falls back to the old free-text schedule. */
export function groupSchedule(g: { days: number[]; time: string; endTime: string; schedule: string }, locale: Locale): string {
  if (!g.days.length) return g.schedule;
  const D = dayNames(locale);
  const days = WEEK.filter((d) => g.days.includes(d)).map((d) => D[d]).join("/");
  const time = g.time ? (g.endTime ? `${g.time}–${g.endTime}` : g.time) : "";
  return [days, time].filter(Boolean).join(" ");
}

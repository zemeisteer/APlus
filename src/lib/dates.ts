/** Calendar days are counted in Tashkent time (UTC+5, no daylight saving). */
const OFFSET_MS = 5 * 3600 * 1000;
export const DAY_MS = 864e5;

/** "YYYY-MM-DD" for the Tashkent calendar day containing `d`. */
export function dayKey(d: Date | number = Date.now()): string {
  return new Date(new Date(d).getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** A DATE column value (UTC midnight) for a day key. */
export function keyToDate(key: string): Date {
  return new Date(key + "T00:00:00.000Z");
}

/** Day key of a DATE column value. */
export function dateToKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(key: string, n: number): string {
  return new Date(keyToDate(key).getTime() + n * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((keyToDate(b).getTime() - keyToDate(a).getTime()) / DAY_MS);
}

/** 0 = Sunday ... 6 = Saturday */
export function weekday(key: string): number {
  return keyToDate(key).getUTCDay();
}

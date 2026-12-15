import { addDays, dayKey, diffDays } from "./dates";

export interface DayData {
  q: number;
  c: number;
  s: number;
}
export type DayMap = Map<string, DayData>;
export type ActStatus = "active" | "slip" | "off";

export const DAILY_GOAL = 10;
/** Active: last activity within 3 days. Slowing: 4–10 days. Inactive: more than 10 days or never. */
export const ACTIVE_DAYS = 3;
export const SLOWING_DAYS = 10;

export function dayData(map: DayMap, key: string): DayData {
  return map.get(key) ?? { q: 0, c: 0, s: 0 };
}

export function sumRange(map: DayMap, n: number, today = dayKey()) {
  let q = 0, c = 0, s = 0, days = 0;
  for (let i = 0; i < n; i++) {
    const d = map.get(addDays(today, -i));
    if (d && d.q > 0) { days++; q += d.q; c += d.c; s += d.s; }
  }
  return { q, c, s, days };
}

/** Current streak counts today if active, otherwise it may end yesterday. */
export function streakOf(map: DayMap, today = dayKey()) {
  let cur = 0;
  let k = today;
  if (!(map.get(k)?.q)) k = addDays(k, -1);
  while (map.get(k)?.q) { cur++; k = addDays(k, -1); }
  const keys = [...map.keys()].filter((x) => (map.get(x)?.q ?? 0) > 0).sort();
  let best = 0, run = 0;
  let prev: string | null = null;
  for (const x of keys) {
    run = prev && diffDays(prev, x) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = x;
  }
  return { cur, best };
}

/** Days since the last active day (0 = today), or null if never active. */
export function lastAgoFromKey(lastKey: string | null | undefined, today = dayKey()): number | null {
  if (!lastKey) return null;
  return Math.max(0, diffDays(lastKey, today));
}

export function lastAgo(map: DayMap, today = dayKey()): number | null {
  let last: string | null = null;
  for (const [k, v] of map) if (v.q > 0 && (!last || k > last)) last = k;
  return lastAgoFromKey(last, today);
}

export function statusFromAgo(ago: number | null): ActStatus {
  if (ago === null || ago > SLOWING_DAYS) return "off";
  return ago <= ACTIVE_DAYS ? "active" : "slip";
}

/** Heatmap intensity 0–4. */
export function level(q: number, max: number): number {
  return q <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((q / max) * 4)));
}

/** Monday-aligned list of day keys covering `weeks` weeks and ending with the current week. Future days are null. */
/** Calendar days of one year (Monday-aligned weeks); days outside the year or in the future are null. */
export function yearDays(year: number, today = dayKey()): (string | null)[] {
  const first = `${year}-01-01`;
  const dow = (new Date(first + "T00:00:00Z").getUTCDay() + 6) % 7;
  const start = addDays(first, -dow);
  const last = `${year}-12-31`;
  const out: (string | null)[] = [];
  for (let k = start; out.length % 7 !== 0 || k <= last; k = addDays(k, 1)) {
    out.push(k < first || k > last || k > today ? null : k);
  }
  return out;
}

export function heatDays(weeks: number, today = dayKey()): (string | null)[] {
  const dow = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7; // Monday = 0
  const start = addDays(today, -dow - (weeks - 1) * 7);
  const out: (string | null)[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const k = addDays(start, i);
    out.push(k > today ? null : k);
  }
  return out;
}

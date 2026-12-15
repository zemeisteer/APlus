import { db } from "./db";
import { addDays, dateToKey, dayKey, keyToDate } from "./dates";
import type { DayMap } from "./activity";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient | typeof db;

export async function recordActivity(
  tx: Tx,
  studentId: string,
  a: { rwN: number; rwC: number; mN: number; mC: number; seconds: number },
  when: Date = new Date(),
) {
  const day = keyToDate(dayKey(when));
  const q = a.rwN + a.mN;
  const c = a.rwC + a.mC;
  if (q <= 0 && a.seconds <= 0) return;
  await tx.activityDay.upsert({
    where: { studentId_day: { studentId, day } },
    create: { studentId, day, questions: q, correct: c, rwCount: a.rwN, rwCorrect: a.rwC, mathCount: a.mN, mathCorrect: a.mC, seconds: a.seconds },
    update: {
      questions: { increment: q },
      correct: { increment: c },
      rwCount: { increment: a.rwN },
      rwCorrect: { increment: a.rwC },
      mathCount: { increment: a.mN },
      mathCorrect: { increment: a.mC },
      seconds: { increment: a.seconds },
    },
  });
}

/** Day maps for the given students (or all) covering the last `days` days. */
export async function loadDayMaps(studentIds: string[] | null, days = 400): Promise<Map<string, DayMap>> {
  const since = keyToDate(addDays(dayKey(), -days));
  const rows = await db.activityDay.findMany({
    where: { day: { gte: since }, ...(studentIds ? { studentId: { in: studentIds } } : {}) },
    select: { studentId: true, day: true, questions: true, correct: true, seconds: true },
  });
  const out = new Map<string, DayMap>();
  for (const r of rows) {
    let m = out.get(r.studentId);
    if (!m) out.set(r.studentId, (m = new Map()));
    m.set(dateToKey(r.day), { q: r.questions, c: r.correct, s: r.seconds });
  }
  return out;
}

export async function loadDayMap(studentId: string, days = 400): Promise<DayMap> {
  return (await loadDayMaps([studentId], days)).get(studentId) ?? new Map();
}

/** Whole-center totals per day. */
export async function loadCenterMap(days = 400, studentIds: string[] | null = null): Promise<DayMap> {
  const since = keyToDate(addDays(dayKey(), -days));
  const rows = await db.activityDay.groupBy({
    by: ["day"],
    where: { day: { gte: since }, ...(studentIds ? { studentId: { in: studentIds } } : {}) },
    _sum: { questions: true, correct: true, seconds: true },
  });
  return new Map(rows.map((r) => [dateToKey(r.day), { q: r._sum.questions ?? 0, c: r._sum.correct ?? 0, s: r._sum.seconds ?? 0 }]));
}

/** Last active day per student, over all time. */
export async function loadLastActive(): Promise<Map<string, string>> {
  const rows = await db.activityDay.groupBy({ by: ["studentId"], where: { questions: { gt: 0 } }, _max: { day: true } });
  return new Map(rows.filter((r) => r._max.day).map((r) => [r.studentId, dateToKey(r._max.day!)]));
}

/** Section accuracy over all time. */
export async function sectionAccuracy(studentId: string) {
  const r = await db.activityDay.aggregate({
    where: { studentId },
    _sum: { rwCount: true, rwCorrect: true, mathCount: true, mathCorrect: true },
  });
  const s = r._sum;
  return {
    rw: s.rwCount ? Math.round(((s.rwCorrect ?? 0) / s.rwCount) * 100) : 0,
    math: s.mathCount ? Math.round(((s.mathCorrect ?? 0) / s.mathCount) * 100) : 0,
  };
}

/** Years that have any activity (newest first), for the calendar's year switch. */
export async function activityYears(studentIds: string[] | null = null): Promise<number[]> {
  const r = await db.activityDay.aggregate({ where: studentIds ? { studentId: { in: studentIds } } : {}, _min: { day: true } });
  const first = r._min.day ? r._min.day.getUTCFullYear() : null;
  const now = Number(dayKey().slice(0, 4));
  if (!first) return [];
  const out: number[] = [];
  for (let y = now; y >= first; y--) out.push(y);
  return out;
}

/** Days to load so a whole calendar year (or the last 12 months) is covered. */
export function daysFor(year: number | null): number {
  if (!year) return 400;
  return Math.max(400, Math.ceil((Date.now() - Date.UTC(year, 0, 1)) / 86400000) + 7);
}

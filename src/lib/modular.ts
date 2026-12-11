/**
 * Full-length SAT format: each section has two modules with their own timers.
 * Module 1 mixes difficulties. Module 2 is harder when the student got at least
 * ROUTE_THRESHOLD of module 1 right, easier otherwise (as on the digital SAT).
 */
import { isCorrect, sectionScore, type QType, type Score, type Sec } from "./scoring";

export type Diff = "EASY" | "MEDIUM" | "HARD";
export type Route = "hard" | "easy";
export type PoolQ = { id: string; section: Sec; difficulty: Diff };

export type Module = {
  section: Sec;
  n: 1 | 2;
  size: number;
  minutes: number;
  route: Route | null;
  /** Slice of attempt.questionIds, set when the module starts */
  from: number;
  to: number;
  /** Epoch ms */
  start: number;
  end: number;
};

export type ModularConfig = { rwModuleSize: number; rwModuleMin: number; mathModuleSize: number; mathModuleMin: number };

export const ROUTE_THRESHOLD = 0.6;
const ORDER: Record<Diff, number> = { EASY: 0, MEDIUM: 1, HARD: 2 };

/** The modules a test will have, given how many questions each section's pool holds. */
export function planModules(cfg: ModularConfig, pool: PoolQ[]): Module[] {
  const out: Module[] = [];
  for (const section of ["RW", "MATH"] as const) {
    const c = pool.filter((q) => q.section === section).length;
    if (!c) continue;
    const size = Math.max(1, section === "RW" ? cfg.rwModuleSize : cfg.mathModuleSize);
    const min = Math.max(1, section === "RW" ? cfg.rwModuleMin : cfg.mathModuleMin);
    const s1 = Math.min(size, Math.ceil(c / 2));
    const s2 = Math.min(size, c - s1);
    // A smaller module keeps the same time per question.
    const minutes = (n: number) => Math.max(1, Math.round((min * n) / size));
    out.push({ section, n: 1, size: s1, minutes: minutes(s1), route: null, from: 0, to: 0, start: 0, end: 0 });
    if (s2 > 0) out.push({ section, n: 2, size: s2, minutes: minutes(s2), route: null, from: 0, to: 0, start: 0, end: 0 });
  }
  return out;
}

function shuffle<T>(a: T[], rng: () => number): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Picks a module's questions from the unused pool, ordered easy → hard. */
export function pickModule(pool: PoolQ[], used: Set<string>, section: Sec, size: number, route: Route | null, rng: () => number = Math.random): string[] {
  const avail = pool.filter((q) => q.section === section && !used.has(q.id));
  const b: Record<Diff, PoolQ[]> = { EASY: [], MEDIUM: [], HARD: [] };
  for (const q of shuffle(avail, rng)) b[q.difficulty].push(q);
  let picked: PoolQ[] = [];
  if (route === null) {
    // Round-robin for an even mix.
    const lists = [b.EASY, b.MEDIUM, b.HARD];
    while (picked.length < size && lists.some((l) => l.length)) {
      for (const l of lists) if (picked.length < size && l.length) picked.push(l.shift()!);
    }
  } else {
    const order: Diff[] = route === "hard" ? ["HARD", "MEDIUM", "EASY"] : ["EASY", "MEDIUM", "HARD"];
    picked = order.flatMap((d) => b[d]).slice(0, size);
  }
  return picked.sort((x, y) => ORDER[x.difficulty] - ORDER[y.difficulty]).map((q) => q.id);
}

export function routeFor(correct: number, count: number): Route {
  return count > 0 && correct / count >= ROUTE_THRESHOLD ? "hard" : "easy";
}

/** Section estimate. On the easier route the section tops out at 640, as on the real test where the easier second module caps the score. */
export function modularSectionScore(correct: number, count: number, route: Route | null): number {
  if (!count) return 0;
  if (route !== "easy") return sectionScore(correct, count);
  return 200 + Math.round((correct / count) * 44) * 10;
}

type GQ = { id: string; section: Sec; type: QType; answer: string };

export function moduleCorrect(m: Module, ids: string[], byId: Map<string, GQ>, answers: Record<string, unknown>): number {
  return ids.slice(m.from, m.to).filter((id) => {
    const q = byId.get(id);
    return q ? isCorrect(q, answers[id]) : false;
  }).length;
}

export function scoreModular(modules: Module[], ids: string[], qs: GQ[], answers: Record<string, unknown>): Score {
  const byId = new Map(qs.map((q) => [q.id, q]));
  const sec = (s: Sec) => {
    const ms = modules.filter((m) => m.section === s && m.to > m.from);
    const correct = ms.reduce((n, m) => n + moduleCorrect(m, ids, byId, answers), 0);
    const count = ms.reduce((n, m) => n + (m.to - m.from), 0);
    const route = ms.find((m) => m.n === 2)?.route ?? null;
    return { correct, count, score: modularSectionScore(correct, count, route) };
  };
  const rw = sec("RW");
  const m = sec("MATH");
  return {
    rwCorrect: rw.correct, rwCount: rw.count, mathCorrect: m.correct, mathCount: m.count,
    rwScore: rw.score, mathScore: m.score, total: (rw.score || 200) + (m.score || 200),
  };
}

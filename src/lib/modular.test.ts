import { describe, expect, it } from "vitest";
import { modularSectionScore, pickModule, planModules, routeFor, scoreModular, type Module, type PoolQ } from "./modular";

const cfg = { rwModuleSize: 27, rwModuleMin: 32, mathModuleSize: 22, mathModuleMin: 35 };
const pool = (sec: "RW" | "MATH", n: number): PoolQ[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${sec}${i}`, section: sec, difficulty: (["EASY", "MEDIUM", "HARD"] as const)[i % 3] }));
let seed = 1;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

describe("modular SAT", () => {
  it("plans full-size modules for a big bank", () => {
    const p = planModules(cfg, [...pool("RW", 100), ...pool("MATH", 100)]);
    expect(p.map((m) => [m.section, m.n, m.size, m.minutes])).toEqual([["RW", 1, 27, 32], ["RW", 2, 27, 32], ["MATH", 1, 22, 35], ["MATH", 2, 22, 35]]);
  });
  it("shrinks modules and keeps the pace for a small bank", () => {
    const p = planModules(cfg, [...pool("RW", 9), ...pool("MATH", 1)]);
    expect(p.map((m) => [m.section, m.n, m.size])).toEqual([["RW", 1, 5], ["RW", 2, 4], ["MATH", 1, 1]]);
    expect(p[0].minutes).toBe(Math.round((32 * 5) / 27));
  });
  it("module 1 mixes difficulties; module 2 follows the route", () => {
    const P = pool("RW", 30);
    const m1 = pickModule(P, new Set(), "RW", 9, null, rng);
    const d = (id: string) => P.find((q) => q.id === id)!.difficulty;
    expect(m1.map(d).filter((x) => x === "HARD")).toHaveLength(3);
    const used = new Set(m1);
    const hard = pickModule(P, used, "RW", 7, "hard", rng);
    expect(hard.every((id) => d(id) === "HARD")).toBe(true);
    expect(hard.some((id) => used.has(id))).toBe(false);
    const easy = pickModule(P, used, "RW", 9, "easy", rng);
    expect(easy.slice(0, 7).every((id) => d(id) === "EASY")).toBe(true);
    expect(easy.map(d)).toEqual([...easy.map(d)].sort((a, b) => ["EASY", "MEDIUM", "HARD"].indexOf(a) - ["EASY", "MEDIUM", "HARD"].indexOf(b)));
  });
  it("routes on 60% and caps the easy route", () => {
    expect(routeFor(6, 10)).toBe("hard");
    expect(routeFor(5, 10)).toBe("easy");
    expect(routeFor(0, 0)).toBe("easy");
    expect(modularSectionScore(10, 10, "hard")).toBe(800);
    expect(modularSectionScore(10, 10, "easy")).toBe(640);
    expect(modularSectionScore(0, 10, "easy")).toBe(200);
  });
  it("scores modules per section", () => {
    const ids = ["a", "b", "c", "d"];
    const qs = ids.map((id) => ({ id, section: "MATH" as const, type: "MCQ" as const, answer: "1" }));
    const base = { size: 2, minutes: 1, start: 0, end: 0 };
    const mods: Module[] = [
      { ...base, section: "MATH", n: 1, route: null, from: 0, to: 2 },
      { ...base, section: "MATH", n: 2, route: "hard", from: 2, to: 4 },
    ];
    const s = scoreModular(mods, ids, qs, { a: "1", b: "1", c: "1", d: "0" });
    expect(s).toMatchObject({ mathCorrect: 3, mathCount: 4, mathScore: 200 + 45 * 10, rwScore: 0, total: 200 + 650 });
  });
});

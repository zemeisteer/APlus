import { describe, expect, it } from "vitest";
import { heatDays, lastAgo, level, statusFromAgo, streakOf, sumRange, type DayMap } from "./activity";
import { addDays } from "./dates";

const T = "2026-12-11";
const mk = (entries: [number, number][]): DayMap => new Map(entries.map(([ago, q]) => [addDays(T, -ago), { q, c: q, s: 60 }]));

describe("activity", () => {
  it("counts the current streak through today or yesterday", () => {
    expect(streakOf(mk([[0, 5], [1, 3], [2, 1], [4, 2]]), T)).toEqual({ cur: 3, best: 3 });
    expect(streakOf(mk([[1, 5], [2, 3]]), T).cur).toBe(2);
    expect(streakOf(mk([[2, 5]]), T).cur).toBe(0);
  });
  it("finds the longest streak", () => {
    expect(streakOf(mk([[10, 1], [11, 1], [12, 1], [13, 1], [0, 1]]), T).best).toBe(4);
  });
  it("sums a window", () => {
    expect(sumRange(mk([[0, 5], [6, 3], [7, 10]]), 7, T)).toEqual({ q: 8, c: 8, s: 120, days: 2 });
  });
  it("classifies Active / Slowing / Inactive", () => {
    expect(statusFromAgo(0)).toBe("active");
    expect(statusFromAgo(3)).toBe("active");
    expect(statusFromAgo(4)).toBe("slip");
    expect(statusFromAgo(10)).toBe("slip");
    expect(statusFromAgo(11)).toBe("off");
    expect(statusFromAgo(null)).toBe("off");
    expect(lastAgo(mk([[5, 1], [9, 2]]), T)).toBe(5);
    expect(lastAgo(new Map(), T)).toBeNull();
  });
  it("levels and heat days", () => {
    expect(level(0, 40)).toBe(0);
    expect(level(1, 40)).toBe(1);
    expect(level(40, 40)).toBe(4);
    expect(level(400, 40)).toBe(4);
    const d = heatDays(2, T); // 2026-12-11 is a Friday
    expect(d).toHaveLength(14);
    expect(d[0]).toBe("2026-11-30");
    expect(d[11]).toBe(T);
    expect(d[12]).toBeNull();
  });
});

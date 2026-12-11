import { describe, expect, it } from "vitest";
import { gradeAnswers, isCorrect, parseNum, scoreOf } from "./scoring";
import { normalizePhone, formatPhone } from "./phone";
import { dayKey } from "./dates";

describe("scoring", () => {
  it("parses numeric answers", () => {
    expect(parseNum("60")).toBe(60);
    expect(parseNum(" 0,5 ")).toBe(0.5);
    expect(parseNum("3/4")).toBe(0.75);
    expect(parseNum("1/0")).toBeNaN();
    expect(parseNum("abc")).toBeNaN();
  });
  it("checks answers", () => {
    expect(isCorrect({ type: "MCQ", answer: "2" }, "2")).toBe(true);
    expect(isCorrect({ type: "MCQ", answer: "2" }, "1")).toBe(false);
    expect(isCorrect({ type: "MCQ", answer: "0" }, "")).toBe(false);
    expect(isCorrect({ type: "NUM", answer: "0.75" }, "3/4")).toBe(true);
    expect(isCorrect({ type: "NUM", answer: "10" }, "10.0")).toBe(true);
  });
  it("scores like the demo", () => {
    expect(scoreOf(4, 7, 3, 7)).toMatchObject({ rwScore: 540, mathScore: 460, total: 1000 });
    expect(scoreOf(7, 7, 7, 7).total).toBe(1600);
    expect(scoreOf(0, 0, 2, 4).total).toBe(200 + 500);
    const s = gradeAnswers(
      [
        { id: "a", section: "RW", type: "MCQ", answer: "1" },
        { id: "b", section: "MATH", type: "NUM", answer: "10" },
      ],
      { a: "1", b: "9" },
    );
    expect(s).toMatchObject({ rwCorrect: 1, rwCount: 1, mathCorrect: 0, mathCount: 1, total: 800 + 200 });
  });
});

describe("phone and dates", () => {
  it("normalizes Uzbek numbers", () => {
    expect(normalizePhone("+998 90 123-45-67")).toBe("998901234567");
    expect(normalizePhone("90 123 45 67")).toBe("998901234567");
    expect(normalizePhone("12345")).toBeNull();
    expect(formatPhone("998901234567")).toBe("+998 90 123 45 67");
  });
  it("uses Tashkent days", () => {
    expect(dayKey(new Date("2026-12-10T19:30:00Z"))).toBe("2026-12-11");
    expect(dayKey(new Date("2026-12-10T18:59:00Z"))).toBe("2026-12-10");
  });
});

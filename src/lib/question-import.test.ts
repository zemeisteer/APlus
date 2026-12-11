import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "./csv";
import { IMPORT_COLUMNS, IMPORT_EXAMPLE, parseQuestionCsv } from "./question-import";

describe("csv", () => {
  it("parses quotes, escaped quotes, newlines and semicolons", () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\n')).toEqual([["a", "b"], ["x, y", 'say "hi"']]);
    expect(parseCsv('a;b\r\n"line1\nline2";2')).toEqual([["a", "b"], ["line1\nline2", "2"]]);
  });
  it("round-trips the template", () => {
    const text = toCsv([[...IMPORT_COLUMNS], ...IMPORT_EXAMPLE]);
    const r = parseQuestionCsv(text);
    expect(r.errors).toEqual([]);
    expect(r.questions).toHaveLength(3);
    expect(r.questions[0]).toMatchObject({ section: "MATH", type: "MCQ", answer: "1", difficulty: "MEDIUM" });
    expect(r.questions[2]).toMatchObject({ type: "NUM", answer: "60", options: [] });
    expect(r.questions[2].explanation.uz).toBe("80 × 0.75 = 60.");
  });
  it("reports row errors", () => {
    const r = parseQuestionCsv("section,type,stem,answer,option_a,option_b,option_c,option_d\nSCIENCE,MCQ,Q?,E,a,b,c,d\nMATH,NUM,Q?,abc,,,,");
    expect(r.questions).toHaveLength(0);
    expect(r.errors.map((e) => e.row)).toEqual([2, 2, 3]);
  });
});

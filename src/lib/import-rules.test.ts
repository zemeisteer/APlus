import { describe, expect, it } from "vitest";
import { getT } from "./i18n";
import { checkRows, guessMapping, parseDay, parseGrade, parseMethod, parseMoney, parseSource, type Lookup } from "./import-rules";

const t = getT("en");
const look: Lookup = {
  groups: [{ id: "g1", name: "SAT-A1" }, { id: "g2", name: "PRE-B2" }],
  courses: [{ id: "c1", names: ["SAT Foundation", "SAT asoslari"] }],
  students: new Map([["998901234567", "s1"]]),
};

describe("guessMapping", () => {
  it("matches headers in any language", () => {
    const m = guessMapping("students", ["Ism familiya", "Telefon", "Guruh", "Maktab", "Something"]);
    expect(m).toMatchObject({ name: 0, phone: 1, groups: 2, school: 3, notes: -1 });
    const p = guessMapping("payments", ["Phone", "Сумма", "Date"]);
    expect(p).toMatchObject({ phone: 0, amount: 1, date: 2 });
  });
});

describe("value parsers", () => {
  it("reads grades, dates, money, sources and methods", () => {
    expect(parseGrade("10-sinf")).toBe("g10");
    expect(parseGrade("Graduate")).toBe("g_grad");
    expect(parseGrade("")).toBe("");
    expect(parseGrade("xyz")).toBeNull();
    expect(parseDay("05.03.2026")).toBe("2026-03-05");
    expect(parseDay("2026-02-30")).toBeNull();
    expect(parseMoney("1 400 000 so'm")).toBe(1400000);
    expect(parseMoney("abc")).toBeNull();
    expect(parseSource("Ofisga keldi")).toBe("WALK_IN");
    expect(parseSource("insta")).toBe("INSTAGRAM");
    expect(parseMethod("Naqd")).toBe("CASH");
  });
});

describe("checkRows", () => {
  it("reports errors per row and keeps good rows", () => {
    const rows = [
      ["Ali Valiyev", "90 111 22 33", "SAT-A1, PRE-B2", "1200"],
      ["", "901112234", "", ""],
      ["Dup", "+998 90 123 45 67", "", ""],
      ["Bad group", "901112299", "NOPE", "2000"],
    ];
    const out = checkRows("students", rows, { name: 0, phone: 1, groups: 2, placementScore: 3 }, look, t);
    expect(out[0].errors).toEqual([]);
    expect(out[0].data).toMatchObject({ phone: "998901112233", groupIds: ["g1", "g2"], placementScore: 1200 });
    expect(out[1].errors[0]).toContain("empty");
    expect(out[2].errors).toContain(t("io_e_phone_taken"));
    expect(out[3].errors.join(" ")).toContain("NOPE");
    expect(out[3].row).toBe(5);
  });

  it("links payments to students by phone", () => {
    const out = checkRows("payments", [["+998901234567", "500000", "2026-01-10"], ["+998900000000", "1", ""]], { phone: 0, amount: 1, date: 2 }, look, t);
    expect(out[0].data).toMatchObject({ studentId: "s1", amount: 500000, method: "CASH", months: 1 });
    expect(out[1].errors).toContain(t("io_e_student"));
  });
});

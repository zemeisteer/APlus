import { parseCsv } from "./csv";
import { parseNum } from "./scoring";

export const IMPORT_COLUMNS = [
  "section", "type", "difficulty", "topic", "passage", "stem",
  "option_a", "option_b", "option_c", "option_d", "answer",
  "explanation_uz", "explanation_en", "explanation_ru",
] as const;

export const IMPORT_EXAMPLE = [
  ["MATH", "MCQ", "MEDIUM", "Algebra", "", "If \\( 2x + 3 = 11 \\), what is \\( x \\)?", "2", "4", "6", "8", "B",
    "2x = 8, demak x = 4.", "2x = 8, so x = 4.", "2x = 8, значит x = 4."],
  ["RW", "MCQ", "EASY", "Transitions", "Prices rose sharply. ______ sales fell.", "Which choice completes the text?", "However,", "Therefore,", "For example,", "Similarly,", "B",
    "Narx oshgani sabab, sotuv tushdi.", "Prices rose, so sales fell: a result.", "Цены выросли, поэтому продажи упали."],
  ["MATH", "NUM", "HARD", "Percentages", "", "A price of $80 drops by 25%. What is the new price?", "", "", "", "", "60", "", "80 × 0.75 = 60.", ""],
];

export type ImportedQuestion = {
  section: "RW" | "MATH";
  type: "MCQ" | "NUM";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topic: string;
  passage: string;
  stem: string;
  options: string[];
  answer: string;
  explanation: { uz: string; en: string; ru: string };
};

export type ImportError = { row: number; msg: string };

const norm = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_");

/** Validates every row. Returns all errors (row numbers are 1-based spreadsheet rows). */
export function parseQuestionCsv(text: string): { questions: ImportedQuestion[]; errors: ImportError[] } {
  const rows = parseCsv(text);
  const errors: ImportError[] = [];
  const questions: ImportedQuestion[] = [];
  if (rows.length < 2) return { questions, errors: [{ row: 1, msg: "empty" }] };
  const head = rows[0].map(norm);
  const col = (name: string) => head.indexOf(name);
  for (const c of ["section", "type", "stem", "answer"]) {
    if (col(c) < 0) errors.push({ row: 1, msg: `missing column "${c}"` });
  }
  if (errors.length) return { questions, errors };
  rows.slice(1).forEach((r, i) => {
    const row = i + 2;
    const get = (name: string, max = 4000) => (col(name) >= 0 ? (r[col(name)] ?? "").trim().slice(0, max) : "");
    const sec = get("section").toUpperCase().replace("&", "").replace(/\s/g, "");
    const section = sec === "RW" || sec === "READINGWRITING" ? "RW" : sec === "MATH" || sec === "M" ? "MATH" : null;
    const ty = get("type").toUpperCase();
    const type = ty === "MCQ" || ty === "MC" || ty === "" ? "MCQ" : ty === "NUM" || ty === "NUMERIC" || ty === "GRID" ? "NUM" : null;
    const dRaw = get("difficulty").toUpperCase();
    const difficulty = dRaw === "" ? "MEDIUM" : dRaw === "EASY" || dRaw === "MEDIUM" || dRaw === "HARD" ? dRaw : null;
    const stem = get("stem");
    const opts = ["option_a", "option_b", "option_c", "option_d"].map((c) => get(c, 500));
    const ansRaw = get("answer", 32);
    if (!section) errors.push({ row, msg: "section must be RW or MATH" });
    if (!type) errors.push({ row, msg: "type must be MCQ or NUM" });
    if (!difficulty) errors.push({ row, msg: "difficulty must be EASY, MEDIUM or HARD" });
    if (!stem) errors.push({ row, msg: "stem is empty" });
    let answer = "";
    if (type === "MCQ") {
      if (opts.some((o) => !o)) errors.push({ row, msg: "MCQ needs option_a … option_d" });
      const idx = "ABCD".indexOf(ansRaw.toUpperCase());
      if (idx < 0 || ansRaw.length !== 1) errors.push({ row, msg: "answer must be A, B, C or D" });
      answer = String(idx);
    } else if (type === "NUM") {
      if (isNaN(parseNum(ansRaw))) errors.push({ row, msg: "answer must be a number" });
      answer = ansRaw;
    }
    if (errors.some((e) => e.row === row) || !section || !type || !difficulty) return;
    const ex = { uz: get("explanation_uz", 2000), en: get("explanation_en", 2000), ru: get("explanation_ru", 2000) };
    const any = ex.uz || ex.en || ex.ru;
    questions.push({
      section, type, difficulty, topic: get("topic", 80), passage: get("passage"), stem,
      options: type === "MCQ" ? opts : [], answer,
      explanation: { uz: ex.uz || any, en: ex.en || any, ru: ex.ru || any },
    });
  });
  return { questions, errors };
}

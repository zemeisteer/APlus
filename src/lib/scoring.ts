export type QType = "MCQ" | "NUM";
export type Sec = "RW" | "MATH";

const nrm = (v: unknown) => String(v ?? "").trim().replace(",", ".").replace(/\s+/g, "");

/** Parses "60", "-2.5", ".5", "3/4". NaN if not a number. */
export function parseNum(v: unknown): number {
  const s = nrm(v);
  if (/^-?\d+(\.\d+)?\/\d+(\.\d+)?$/.test(s)) {
    const [a, b] = s.split("/");
    const den = parseFloat(b);
    return den === 0 ? NaN : parseFloat(a) / den;
  }
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
}

export function hasAnswer(v: unknown): boolean {
  return v !== undefined && v !== null && String(v).trim() !== "";
}

export function isCorrect(q: { type: QType; answer: string }, ua: unknown): boolean {
  if (!hasAnswer(ua)) return false;
  if (q.type === "MCQ") return String(ua).trim() === String(q.answer).trim();
  const a = parseNum(ua);
  const b = parseNum(q.answer);
  return !isNaN(a) && !isNaN(b) && Math.abs(a - b) < 1e-9;
}

/** Section score estimate on the 200–800 scale (0 when the section had no questions). */
export function sectionScore(correct: number, count: number): number {
  return count ? 200 + Math.round((correct / count) * 60) * 10 : 0;
}

export interface Score {
  rwCorrect: number;
  rwCount: number;
  mathCorrect: number;
  mathCount: number;
  rwScore: number;
  mathScore: number;
  total: number;
}

export function scoreOf(rwCorrect: number, rwCount: number, mathCorrect: number, mathCount: number): Score {
  const rwScore = sectionScore(rwCorrect, rwCount);
  const mathScore = sectionScore(mathCorrect, mathCount);
  return { rwCorrect, rwCount, mathCorrect, mathCount, rwScore, mathScore, total: (rwScore || 200) + (mathScore || 200) };
}

export function gradeAnswers(
  questions: { id: string; section: Sec; type: QType; answer: string }[],
  answers: Record<string, unknown>,
): Score {
  let rwC = 0, rwN = 0, mC = 0, mN = 0;
  for (const q of questions) {
    const ok = isCorrect(q, answers[q.id]);
    if (q.section === "RW") { rwN++; if (ok) rwC++; } else { mN++; if (ok) mC++; }
  }
  return scoreOf(rwC, rwN, mC, mN);
}

/** Display form of the correct answer: "B" for MCQ, the number for NUM. */
export function answerLabel(type: QType, answer: string): string {
  return type === "MCQ" ? "ABCD"[Number(answer)] ?? "?" : answer;
}

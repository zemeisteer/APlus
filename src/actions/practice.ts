"use server";
import { db } from "@/lib/db";
import { getStudent } from "@/lib/auth";
import { isLocale, L } from "@/lib/i18n";
import { answerLabel, isCorrect } from "@/lib/scoring";
import { recordActivity } from "@/lib/activity-db";
import { dayKey, keyToDate } from "@/lib/dates";

export type PracticeQ = { id: string; section: "RW" | "MATH"; type: "MCQ" | "NUM"; passage: string; stem: string; options: string[]; imageId: string | null };
export type PracticeFeedback = { correct: boolean; answer: string; explanation: string; today: number };

export async function nextPractice(section: "all" | "RW" | "MATH", exclude: string[]): Promise<PracticeQ | null> {
  if (!(await getStudent())) return null;
  const base = { active: true, draft: false, ...(section === "all" ? {} : { section }) };
  const ex = Array.isArray(exclude) ? exclude.slice(-200) : [];
  let where = { ...base, id: { notIn: ex } };
  let n = await db.question.count({ where });
  if (!n) {
    where = { ...base, id: { notIn: [] } };
    n = await db.question.count({ where });
  }
  if (!n) return null;
  const q = await db.question.findFirst({
    where,
    skip: Math.floor(Math.random() * n),
    orderBy: { id: "asc" },
    select: { id: true, section: true, type: true, passage: true, stem: true, options: true, imageId: true },
  });
  return q;
}

export async function answerPractice(questionId: string, answer: string, seconds: number, locale: string): Promise<PracticeFeedback | null> {
  const s = await getStudent();
  if (!s) return null;
  const q = await db.question.findUnique({ where: { id: questionId } });
  if (!q) return null;
  const ans = String(answer ?? "").trim().slice(0, 32);
  if (!ans) return null;
  const ok = isCorrect(q, ans);
  const secs = Math.max(1, Math.min(300, Math.round(Number(seconds) || 0)));
  await db.$transaction(async (tx) => {
    await tx.practiceAnswer.create({ data: { studentId: s.id, questionId: q.id, answer: ans, correct: ok, seconds: secs } });
    const rw = q.section === "RW";
    await recordActivity(tx, s.id, { rwN: rw ? 1 : 0, rwC: rw && ok ? 1 : 0, mN: rw ? 0 : 1, mC: !rw && ok ? 1 : 0, seconds: secs });
  });
  const today = await db.activityDay.findUnique({ where: { studentId_day: { studentId: s.id, day: keyToDate(dayKey()) } } });
  return {
    correct: ok,
    answer: answerLabel(q.type, q.answer),
    explanation: L(q.explanation, isLocale(locale) ? locale : "uz"),
    today: today?.questions ?? 0,
  };
}

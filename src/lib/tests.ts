import { db } from "./db";
import { gradeAnswers } from "./scoring";
import { recordActivity } from "./activity-db";

/** Accept saves this long after the deadline to absorb network latency. */
export const GRACE_MS = 30_000;

/** Ordered question ids for a test: Reading & Writing first, then Math. Only active questions. */
export async function testQuestionIds(test: { id: string; useAllQuestions: boolean }): Promise<string[]> {
  const qs = test.useAllQuestions
    ? await db.question.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, select: { id: true, section: true } })
    : (
        await db.testQuestion.findMany({
          where: { testId: test.id, question: { active: true } },
          orderBy: { position: "asc" },
          select: { question: { select: { id: true, section: true } } },
        })
      ).map((r) => r.question);
  return qs.filter((q) => q.section === "RW").map((q) => q.id).concat(qs.filter((q) => q.section === "MATH").map((q) => q.id));
}

export function cleanAnswers(raw: unknown, allowed: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object") return out;
  const set = new Set(allowed);
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!set.has(k)) continue;
    const s = String(v ?? "").trim().slice(0, 32);
    if (s) out[k] = s;
  }
  return out;
}

/** Score and close an attempt. Idempotent: a second call does nothing. */
export async function finalizeAttempt(attemptId: string) {
  const a = await db.attempt.findUnique({ where: { id: attemptId } });
  if (!a || a.status !== "IN_PROGRESS") return a;
  const qs = await db.question.findMany({ where: { id: { in: a.questionIds } }, select: { id: true, section: true, type: true, answer: true } });
  const score = gradeAnswers(qs, (a.answers ?? {}) as Record<string, unknown>);
  const now = new Date();
  const end = now < a.endsAt ? now : a.endsAt;
  const timeSec = Math.max(0, Math.round((end.getTime() - a.startedAt.getTime()) / 1000));
  return db.$transaction(async (tx) => {
    const r = await tx.attempt.updateMany({
      where: { id: a.id, status: "IN_PROGRESS" },
      data: { status: "SUBMITTED", submittedAt: end, timeSec, ...score },
    });
    if (r.count === 1) {
      await recordActivity(tx, a.studentId, { rwN: score.rwCount, rwC: score.rwCorrect, mN: score.mathCount, mC: score.mathCorrect, seconds: timeSec }, end);
    }
    return tx.attempt.findUnique({ where: { id: a.id } });
  });
}

/** Close any of a student's attempts whose time has run out. */
export async function finalizeExpired(studentId: string) {
  const stale = await db.attempt.findMany({
    where: { studentId, status: "IN_PROGRESS", endsAt: { lt: new Date(Date.now() - GRACE_MS) } },
    select: { id: true },
  });
  for (const s of stale) await finalizeAttempt(s.id);
}

"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getStudent } from "@/lib/auth";
import { isLocale } from "@/lib/i18n";
import { GRACE_MS, cleanAnswers, finalizeAttempt, finalizeExpired, testQuestionIds } from "@/lib/tests";

export async function startTest(fd: FormData) {
  const l = String(fd.get("locale"));
  const locale = isLocale(l) ? l : "uz";
  const s = await getStudent();
  if (!s) redirect(`/${locale}/login`);
  const test = await db.test.findUnique({ where: { id: String(fd.get("testId")) } });
  if (!test || !test.published) redirect(`/${locale}/cabinet`);
  await finalizeExpired(s.id);
  const open = await db.attempt.findFirst({ where: { studentId: s.id, testId: test.id, status: "IN_PROGRESS" }, select: { id: true } });
  if (open) redirect(`/${locale}/cabinet/test/${open.id}`);
  const questionIds = await testQuestionIds(test);
  if (!questionIds.length) redirect(`/${locale}/cabinet?err=noq`);
  const a = await db.attempt.create({
    data: { studentId: s.id, testId: test.id, questionIds, endsAt: new Date(Date.now() + test.minutes * 60_000) },
  });
  redirect(`/${locale}/cabinet/test/${a.id}`);
}

type SaveResult = { ok: true } | { ok: false; closed: boolean };

async function ownOpenAttempt(attemptId: string) {
  const s = await getStudent();
  if (!s) return null;
  const a = await db.attempt.findUnique({ where: { id: attemptId } });
  if (!a || a.studentId !== s.id) return null;
  return a;
}

export async function saveProgress(attemptId: string, answers: Record<string, string>, flags: string[]): Promise<SaveResult> {
  const a = await ownOpenAttempt(attemptId);
  if (!a) return { ok: false, closed: false };
  if (a.status !== "IN_PROGRESS" || Date.now() > a.endsAt.getTime() + GRACE_MS) return { ok: false, closed: true };
  const ids = a.questionIds;
  await db.attempt.updateMany({
    where: { id: a.id, status: "IN_PROGRESS" },
    data: { answers: cleanAnswers(answers, ids), flags: (Array.isArray(flags) ? flags : []).filter((f) => ids.includes(f)) },
  });
  return { ok: true };
}

export async function submitAttempt(attemptId: string, answers: Record<string, string>, flags: string[]): Promise<{ ok: boolean }> {
  const a = await ownOpenAttempt(attemptId);
  if (!a) return { ok: false };
  if (a.status === "IN_PROGRESS") {
    await saveProgress(attemptId, answers, flags);
    await finalizeAttempt(attemptId);
  }
  return { ok: true };
}

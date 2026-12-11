"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getStudent } from "@/lib/auth";
import { isLocale } from "@/lib/i18n";
import { GRACE_MS, advanceAttempt, cleanAnswers, createAttempt, finalizeExpired, openIds } from "@/lib/tests";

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
  const a = await createAttempt(s.id, test);
  if (!a) redirect(`/${locale}/cabinet?err=noq`);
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
  // Only the open module can change; answers to earlier modules are kept as they were.
  const ids = openIds(a);
  const kept = Object.fromEntries(Object.entries((a.answers ?? {}) as Record<string, string>).filter(([k]) => !ids.includes(k)));
  const keptFlags = a.flags.filter((f) => !ids.includes(f));
  const r = await db.attempt.updateMany({
    where: { id: a.id, status: "IN_PROGRESS", stage: a.stage },
    data: {
      answers: { ...kept, ...cleanAnswers(answers, ids) },
      flags: keptFlags.concat((Array.isArray(flags) ? flags : []).filter((f) => ids.includes(f))),
    },
  });
  return r.count ? { ok: true } : { ok: false, closed: true };
}

/**
 * Ends the open part of the test: the current module (the next one starts) or, on the last module
 * or a single-timer test, the whole test (it is scored).
 */
export async function submitAttempt(attemptId: string, answers: Record<string, string>, flags: string[]): Promise<{ ok: boolean; done: boolean }> {
  const a = await ownOpenAttempt(attemptId);
  if (!a) return { ok: false, done: false };
  if (a.status !== "IN_PROGRESS") return { ok: true, done: true };
  await saveProgress(attemptId, answers, flags);
  const after = await advanceAttempt(attemptId);
  return { ok: true, done: after?.status !== "IN_PROGRESS" };
}

import { db } from "./db";
import { gradeAnswers } from "./scoring";
import { recordActivity } from "./activity-db";
import { moduleCorrect, pickModule, planModules, routeFor, scoreModular, type Module, type PoolQ } from "./modular";
import type { Prisma } from "@/generated/prisma/client";

/** Accept saves this long after the deadline to absorb network latency. */
export const GRACE_MS = 30_000;

type TestRef = { id: string; useAllQuestions: boolean; bankDifficulties?: ("EASY" | "MEDIUM" | "HARD")[]; bankTopics?: string[] };

/** The bank filter of a test that draws from the question bank. Drafts never count. */
export function bankWhere(test: Pick<TestRef, "bankDifficulties" | "bankTopics">): Prisma.QuestionWhereInput {
  const diffs = test.bankDifficulties ?? [];
  const topics = test.bankTopics ?? [];
  return {
    active: true,
    draft: false,
    ...(diffs.length ? { difficulty: { in: diffs } } : {}),
    ...(topics.length ? { topic: { in: topics, mode: "insensitive" } } : {}),
  };
}

/**
 * Active, approved questions a test draws from, Reading & Writing first. Bank tests use the test's
 * difficulty and topic filter; adaptive tests then pick module 2 by difficulty from this pool.
 */
export async function testPool(test: TestRef): Promise<PoolQ[]> {
  const select = { id: true, section: true, difficulty: true } as const;
  const qs = test.useAllQuestions
    ? await db.question.findMany({ where: bankWhere(test), orderBy: { createdAt: "asc" }, select })
    : (
        await db.testQuestion.findMany({
          where: { testId: test.id, question: { active: true, draft: false } },
          orderBy: { position: "asc" },
          select: { question: { select } },
        })
      ).map((r) => r.question);
  return qs.filter((q) => q.section === "RW").concat(qs.filter((q) => q.section === "MATH"));
}

/** Ordered question ids for a classic (single-timer) test. */
export async function testQuestionIds(test: TestRef): Promise<string[]> {
  return (await testPool(test)).map((q) => q.id);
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

export const modulesOf = (a: { modules: unknown }): Module[] => (Array.isArray(a.modules) ? (a.modules as Module[]) : []);

/** Question ids the student may answer right now: the current module, or the whole test. */
export function openIds(a: { questionIds: string[]; modules: unknown; stage: number }): string[] {
  const m = modulesOf(a)[a.stage];
  return m ? a.questionIds.slice(m.from, m.to) : a.questionIds;
}

type TestFull = TestRef & { minutes: number; modular: boolean; rwModuleSize: number; rwModuleMin: number; mathModuleSize: number; mathModuleMin: number };

/** Creates an attempt. Returns null when the test has no questions. */
export async function createAttempt(studentId: string, test: TestFull) {
  const now = Date.now();
  const pool = await testPool(test);
  if (!pool.length) return null;
  if (!test.modular) {
    return db.attempt.create({ data: { studentId, testId: test.id, questionIds: pool.map((q) => q.id), endsAt: new Date(now + test.minutes * 60_000) } });
  }
  const modules = planModules(test, pool);
  const first = modules[0];
  const ids = pickModule(pool, new Set(), first.section, first.size, null);
  modules[0] = { ...first, from: 0, to: ids.length, start: now };
  return db.attempt.create({
    data: {
      studentId, testId: test.id, questionIds: ids, stage: 0,
      modules: modules as unknown as Prisma.InputJsonValue,
      endsAt: new Date(now + first.minutes * 60_000),
    },
  });
}

/**
 * Closes the current module and opens the next one, routed by how module 1 of the section went.
 * On the last module it scores the attempt instead. Safe to call twice: only one call wins.
 */
export async function advanceAttempt(attemptId: string) {
  const a = await db.attempt.findUnique({ where: { id: attemptId }, include: { test: true } });
  if (!a || a.status !== "IN_PROGRESS") return a;
  const modules = modulesOf(a);
  if (!a.test.modular || !modules.length || a.stage >= modules.length - 1) return finalizeAttempt(a.id);
  const now = Date.now();
  const late = now > a.endsAt.getTime() + GRACE_MS;
  // A module left to time out ends at its deadline, and the clock of the next one started then.
  const end = Math.min(now, a.endsAt.getTime());
  const start = late ? a.endsAt.getTime() : now;
  const cur = { ...modules[a.stage], end };
  modules[a.stage] = cur;
  const pool = await testPool(a.test);
  const used = new Set(a.questionIds);
  let ids = [...a.questionIds];
  let stage = a.stage + 1;
  // Skip modules that can no longer be filled (questions archived since the start).
  for (; stage < modules.length; stage++) {
    const next = modules[stage];
    let route: Module["route"] = null;
    if (next.n === 2) {
      const m1 = modules.find((m) => m.section === next.section && m.n === 1 && m.to > m.from);
      if (m1) {
        const qs = await db.question.findMany({ where: { id: { in: ids.slice(m1.from, m1.to) } }, select: { id: true, section: true, type: true, answer: true } });
        route = routeFor(moduleCorrect(m1, ids, new Map(qs.map((q) => [q.id, q])), (a.answers ?? {}) as Record<string, unknown>), m1.to - m1.from);
      }
    }
    const picked = pickModule(pool, used, next.section, next.size, route);
    if (!picked.length) continue;
    modules[stage] = { ...next, route, from: ids.length, to: ids.length + picked.length, start };
    ids = ids.concat(picked);
    break;
  }
  if (stage >= modules.length) {
    await db.attempt.updateMany({ where: { id: a.id, stage: a.stage, status: "IN_PROGRESS" }, data: { modules: modules as unknown as Prisma.InputJsonValue } });
    return finalizeAttempt(a.id);
  }
  await db.attempt.updateMany({
    where: { id: a.id, stage: a.stage, status: "IN_PROGRESS" },
    data: {
      stage, questionIds: ids,
      modules: modules as unknown as Prisma.InputJsonValue,
      endsAt: new Date(start + modules[stage].minutes * 60_000),
    },
  });
  return db.attempt.findUnique({ where: { id: a.id } });
}

/** Score and close an attempt. Idempotent: a second call does nothing. */
export async function finalizeAttempt(attemptId: string) {
  const a = await db.attempt.findUnique({ where: { id: attemptId } });
  if (!a || a.status !== "IN_PROGRESS") return a;
  const qs = await db.question.findMany({ where: { id: { in: a.questionIds } }, select: { id: true, section: true, type: true, answer: true } });
  const answers = (a.answers ?? {}) as Record<string, unknown>;
  const now = new Date();
  const end = now < a.endsAt ? now : a.endsAt;
  const modules = modulesOf(a);
  let timeSec: number;
  let score;
  let data: Prisma.AttemptUpdateManyMutationInput = {};
  if (modules.length) {
    const cur = modules[a.stage];
    if (cur && !cur.end) modules[a.stage] = { ...cur, end: end.getTime() };
    timeSec = Math.round(modules.filter((m) => m.start).reduce((s, m) => s + Math.max(0, (m.end || end.getTime()) - m.start), 0) / 1000);
    score = scoreModular(modules, a.questionIds, qs, answers);
    data = { modules: modules as unknown as Prisma.InputJsonValue };
  } else {
    timeSec = Math.max(0, Math.round((end.getTime() - a.startedAt.getTime()) / 1000));
    score = gradeAnswers(qs, answers);
  }
  return db.$transaction(async (tx) => {
    const r = await tx.attempt.updateMany({
      where: { id: a.id, status: "IN_PROGRESS" },
      data: { ...data, status: "SUBMITTED", submittedAt: end, timeSec, ...score },
    });
    if (r.count === 1) {
      await recordActivity(tx, a.studentId, { rwN: score.rwCount, rwC: score.rwCorrect, mN: score.mathCount, mC: score.mathCorrect, seconds: timeSec }, end);
    }
    return tx.attempt.findUnique({ where: { id: a.id } });
  });
}

/** Moves an attempt past every deadline that has already gone by (each module left to run out). */
export async function syncAttempt(attemptId: string) {
  for (let i = 0; i < 8; i++) {
    const a = await db.attempt.findUnique({ where: { id: attemptId }, select: { status: true, endsAt: true } });
    if (!a || a.status !== "IN_PROGRESS" || Date.now() <= a.endsAt.getTime() + GRACE_MS) return;
    await advanceAttempt(attemptId);
  }
}

/** Close or move on any of a student's attempts whose time has run out. */
export async function finalizeExpired(studentId: string) {
  const stale = await db.attempt.findMany({
    where: { studentId, status: "IN_PROGRESS", endsAt: { lt: new Date(Date.now() - GRACE_MS) } },
    select: { id: true },
  });
  for (const s of stale) await syncAttempt(s.id);
}

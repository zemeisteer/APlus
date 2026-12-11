"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getT, isLocale, LOCALES, type Locale } from "@/lib/i18n";
import { normalizePhone } from "@/lib/phone";
import { parseNum } from "@/lib/scoring";
import { parseQuestionCsv } from "@/lib/question-import";
import {
  clearFailures, createSession, destroyAllSessions, destroySession, getAdmin, hashPassword,
  noteFailure, tempPassword, throttled, verifyPassword,
} from "@/lib/auth";

export type FormState = { error?: string; ok?: string };
export type PwResult = { password?: string; error?: string; studentId?: string };

const loc = (fd: FormData): Locale => {
  const l = String(fd.get("locale"));
  return isLocale(l) ? l : "uz";
};
const str = (fd: FormData, k: string, max = 2000) => String(fd.get(k) ?? "").trim().slice(0, max);
const int = (fd: FormData, k: string, def = 0) => {
  const n = Math.round(Number(fd.get(k)));
  return Number.isFinite(n) ? n : def;
};
const ltext = (fd: FormData, prefix: string, max = 2000) => Object.fromEntries(LOCALES.map((l) => [l, str(fd, `${prefix}_${l}`, max)]));
const fillL = (o: Record<string, string>) => {
  const any = o.uz || o.en || o.ru || "";
  return Object.fromEntries(LOCALES.map((l) => [l, o[l] || any]));
};

async function admin() {
  const a = await getAdmin();
  if (!a) throw new Error("Not signed in");
  return a;
}
const refresh = (locale: string) => revalidatePath(`/${locale}/admin`, "layout");

/* ---------- sign-in ---------- */

export async function loginAdmin(_p: FormState, fd: FormData): Promise<FormState> {
  const locale = loc(fd);
  const t = getT(locale);
  const email = str(fd, "email", 200).toLowerCase();
  const password = String(fd.get("password") || "");
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const key = `a:${email}:${ip}`;
  if (throttled(key)) return { error: t("err_too_many") };
  const a = await db.admin.findUnique({ where: { email } });
  if (!a || !(await verifyPassword(password, a.passwordHash))) {
    noteFailure(key);
    return { error: t("adm_err") };
  }
  clearFailures(key);
  await db.admin.update({ where: { id: a.id }, data: { lastLoginAt: new Date() } });
  await createSession("ADMIN", a.id);
  redirect(`/${locale}/admin`);
}

export async function logoutAdmin(fd: FormData) {
  await destroySession("ADMIN");
  redirect(`/${loc(fd)}/admin/login`);
}

/* ---------- applications ---------- */

const AppStatus = z.enum(["NEW", "CONTACTED", "ENROLLED", "DECLINED"]);

export async function setApplicationStatus(id: string, status: string, locale: string) {
  await admin();
  await db.application.update({ where: { id }, data: { status: AppStatus.parse(status) } });
  refresh(locale);
}

export async function deleteApplication(id: string, locale: string) {
  await admin();
  await db.application.delete({ where: { id } });
  refresh(locale);
}

/** Create (or link) a student account for an application. Returns a temporary password for new accounts. */
export async function applicationToStudent(id: string, locale: string): Promise<PwResult> {
  await admin();
  const app = await db.application.findUnique({ where: { id } });
  if (!app) return { error: "not found" };
  const existing = await db.student.findUnique({ where: { phone: app.phone } });
  if (existing) {
    await db.application.update({ where: { id }, data: { studentId: existing.id, status: "ENROLLED" } });
    refresh(locale);
    return { studentId: existing.id };
  }
  const password = tempPassword();
  const s = await db.student.create({
    data: { name: app.name, phone: app.phone, passwordHash: await hashPassword(password), mustChangePassword: true },
  });
  await db.application.updateMany({ where: { phone: app.phone }, data: { studentId: s.id } });
  await db.application.update({ where: { id }, data: { status: "ENROLLED" } });
  // No revalidation here: the page refreshes after the admin closes the password dialog.
  void locale;
  return { password, studentId: s.id };
}

/* ---------- students ---------- */

export async function addStudent(_p: PwResult, fd: FormData): Promise<PwResult> {
  await admin();
  const locale = loc(fd);
  const t = getT(locale);
  const name = str(fd, "name", 120);
  const phone = normalizePhone(str(fd, "phone", 40));
  if (name.length < 2) return { error: t("err_name") };
  if (!phone) return { error: t("err_phone") };
  if (await db.student.findUnique({ where: { phone } })) return { error: t("err_phone_taken") };
  const password = tempPassword();
  const s = await db.student.create({ data: { name, phone, passwordHash: await hashPassword(password), mustChangePassword: true } });
  await db.application.updateMany({ where: { phone, studentId: null }, data: { studentId: s.id } });
  refresh(locale);
  return { password, studentId: s.id };
}

export async function resetStudentPassword(id: string, locale: string): Promise<PwResult> {
  await admin();
  const password = tempPassword();
  await db.student.update({ where: { id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } });
  await destroyAllSessions("STUDENT", id);
  refresh(locale);
  return { password, studentId: id };
}

export async function deleteStudent(id: string, locale: string) {
  await admin();
  await destroyAllSessions("STUDENT", id);
  await db.student.delete({ where: { id } });
  refresh(locale);
  redirect(`/${locale}/admin/students`);
}

/* ---------- courses ---------- */

export async function saveCourse(fd: FormData) {
  await admin();
  const locale = loc(fd);
  const id = str(fd, "id", 40);
  const name = fillL(ltext(fd, "n", 120));
  if (!name.uz) redirect(`/${locale}/admin/courses/${id || "new"}?err=1`);
  const days = fd.getAll("day").map(Number).filter((d) => d >= 0 && d <= 6);
  const data = {
    name,
    desc: ltext(fd, "d", 1000),
    target: str(fd, "target", 40),
    months: Math.max(1, int(fd, "months", 1)),
    days: days.length ? days : [1, 3, 5],
    time: /^\d{2}:\d{2}$/.test(str(fd, "time")) ? str(fd, "time") : "15:00",
    price: Math.max(0, int(fd, "price")),
    seats: Math.max(0, int(fd, "seats")),
    sortOrder: int(fd, "sortOrder"),
    active: fd.get("active") === "on",
  };
  if (id) await db.course.update({ where: { id }, data });
  else await db.course.create({ data });
  refresh(locale);
  revalidatePath(`/${locale}`, "layout");
  redirect(`/${locale}/admin/courses?saved=1`);
}

export async function setCourseActive(id: string, locale: string, active: boolean) {
  await admin();
  await db.course.update({ where: { id }, data: { active } });
  refresh(locale);
}

export async function deleteCourse(id: string, locale: string) {
  await admin();
  await db.course.delete({ where: { id } });
  refresh(locale);
}

/* ---------- tests ---------- */

export async function saveTest(fd: FormData) {
  await admin();
  const locale = loc(fd);
  const id = str(fd, "id", 40);
  await db.test.update({
    where: { id },
    data: {
      title: fillL(ltext(fd, "title", 120)),
      minutes: Math.max(1, Math.min(300, int(fd, "minutes", 30))),
      published: fd.get("published") === "on",
      useAllQuestions: fd.get("useAll") === "on",
    },
  });
  const picked = fd.getAll("q").map(String);
  if (fd.get("useAll") !== "on" && fd.get("pickedSent") === "1") {
    const valid = await db.question.findMany({ where: { id: { in: picked } }, select: { id: true, section: true, createdAt: true }, orderBy: { createdAt: "asc" } });
    const ordered = valid.filter((q) => q.section === "RW").concat(valid.filter((q) => q.section === "MATH"));
    await db.$transaction([
      db.testQuestion.deleteMany({ where: { testId: id } }),
      db.testQuestion.createMany({ data: ordered.map((q, i) => ({ testId: id, questionId: q.id, position: i })) }),
    ]);
  }
  refresh(locale);
  redirect(`/${locale}/admin/tests?saved=1`);
}

/* ---------- questions ---------- */

export async function saveQuestion(_p: FormState, fd: FormData): Promise<FormState> {
  await admin();
  const locale = loc(fd);
  const t = getT(locale);
  const id = str(fd, "id", 40);
  const section = z.enum(["RW", "MATH"]).parse(fd.get("section"));
  const type = z.enum(["MCQ", "NUM"]).parse(fd.get("type"));
  const stem = str(fd, "stem", 4000);
  let options: string[] = [];
  let answer: string;
  if (type === "MCQ") {
    options = [0, 1, 2, 3].map((i) => str(fd, `o${i}`, 500));
    answer = String(Math.max(0, Math.min(3, int(fd, "correct"))));
    if (options.some((o) => !o)) return { error: t("q_err") };
  } else {
    answer = str(fd, "numans", 32);
    if (isNaN(parseNum(answer))) return { error: t("q_err") };
  }
  if (!stem) return { error: t("q_err") };
  const difficulty = z.enum(["EASY", "MEDIUM", "HARD"]).catch("MEDIUM").parse(fd.get("difficulty"));
  const data: Prisma.QuestionUncheckedUpdateInput & Prisma.QuestionUncheckedCreateInput = {
    section, type, stem, options, answer, difficulty, topic: str(fd, "topic", 80),
    passage: str(fd, "passage", 4000), explanation: fillL(ltext(fd, "ex", 2000)),
  };
  const file = fd.get("image");
  if (file instanceof File && file.size > 0) {
    if (!IMG_TYPES.includes(file.type) || file.size > 2 * 1024 * 1024) return { error: t("err_img") };
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!sniffImage(bytes)) return { error: t("err_img") };
    const asset = await db.asset.create({ data: { mime: file.type, size: file.size, data: bytes } });
    data.imageId = asset.id;
  } else if (fd.get("removeImage") === "1") data.imageId = null;
  let qid = id;
  if (id) await db.question.update({ where: { id }, data });
  else qid = (await db.question.create({ data })).id;
  // Optionally add a new question to tests that use a hand-picked list.
  if (!id) {
    const add = fd.getAll("addTo").map(String);
    for (const testId of add) {
      const max = await db.testQuestion.aggregate({ where: { testId }, _max: { position: true } });
      await db.testQuestion.create({ data: { testId, questionId: qid, position: (max._max.position ?? -1) + 1 } });
    }
  }
  refresh(locale);
  redirect(`/${locale}/admin/questions?saved=1`);
}

const IMG_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
/** Checks the file's magic bytes so a renamed file cannot pass as an image. */
function sniffImage(b: Uint8Array) {
  const h = (n: number) => Array.from(b.slice(0, n));
  const eq = (a: number[], sig: number[]) => sig.every((x, i) => a[i] === x);
  return (
    eq(h(8), [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ||
    eq(h(3), [0xff, 0xd8, 0xff]) ||
    eq(h(4), [0x47, 0x49, 0x46, 0x38]) ||
    (eq(h(4), [0x52, 0x49, 0x46, 0x46]) && eq(Array.from(b.slice(8, 12)), [0x57, 0x45, 0x42, 0x50]))
  );
}

export async function setQuestionActive(id: string, active: boolean, locale: string) {
  await admin();
  await db.question.update({ where: { id }, data: { active } });
  refresh(locale);
}

/* ---------- site content ---------- */

export async function saveTeacher(fd: FormData) {
  await admin();
  const locale = loc(fd);
  const id = str(fd, "id", 40);
  const data = {
    name: str(fd, "name", 120),
    role: fd.get("role") === "math" ? "math" : "rw",
    years: Math.max(0, int(fd, "years")),
    satScore: Math.max(400, Math.min(1600, int(fd, "satScore", 1400))),
    hue: Math.max(0, Math.min(360, int(fd, "hue", 200))),
    sortOrder: int(fd, "sortOrder"),
    active: true,
  };
  if (!data.name) return;
  if (id) await db.teacher.update({ where: { id }, data });
  else await db.teacher.create({ data });
  refresh(locale);
  revalidatePath(`/${locale}`, "layout");
}

export async function deleteTeacher(id: string, locale: string) {
  await admin();
  await db.teacher.delete({ where: { id } });
  refresh(locale);
}

export async function saveResult(fd: FormData) {
  await admin();
  const locale = loc(fd);
  const rw = Math.max(200, Math.min(800, int(fd, "rw", 200)));
  const math = Math.max(200, Math.min(800, int(fd, "math", 200)));
  const name = str(fd, "name", 120);
  if (!name) return;
  await db.showcaseResult.create({ data: { name, rw, math, total: rw + math, year: int(fd, "year", new Date().getFullYear()) } });
  refresh(locale);
}

export async function deleteResult(id: string, locale: string) {
  await admin();
  await db.showcaseResult.delete({ where: { id } });
  refresh(locale);
}

/* ---------- settings ---------- */

export async function saveSettings(fd: FormData) {
  await admin();
  const locale = loc(fd);
  const data = {
    name: str(fd, "name", 80) || "A+ Academy",
    phone: str(fd, "phone", 60),
    hours: str(fd, "hours", 60),
    address: ltext(fd, "addr", 200),
    announce: ltext(fd, "ann", 300),
    showAnnounce: fd.get("show") === "on",
  };
  await db.settings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  revalidatePath(`/${locale}`, "layout");
  redirect(`/${locale}/admin/settings?saved=1`);
}

/* ---------- bulk question import ---------- */

export type ImportState = { error?: string; rows?: { row: number; msg: string }[] };

export async function importQuestions(_p: ImportState, fd: FormData): Promise<ImportState> {
  await admin();
  const locale = loc(fd);
  const t = getT(locale);
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: t("imp_empty") };
  if (file.size > 3 * 1024 * 1024) return { error: t("imp_empty") };
  const { questions, errors } = parseQuestionCsv(await file.text());
  if (errors.length) return { rows: errors.slice(0, 50) };
  if (!questions.length) return { error: t("imp_empty") };
  const addTo = fd.getAll("addTo").map(String).filter(Boolean);
  await db.$transaction(async (tx) => {
    const ids: string[] = [];
    for (const q of questions) ids.push((await tx.question.create({ data: q })).id);
    for (const testId of addTo) {
      const max = await tx.testQuestion.aggregate({ where: { testId }, _max: { position: true } });
      let pos = (max._max.position ?? -1) + 1;
      await tx.testQuestion.createMany({ data: ids.map((questionId) => ({ testId, questionId, position: pos++ })) });
    }
  });
  refresh(locale);
  redirect(`/${locale}/admin/questions?imported=${questions.length}`);
}

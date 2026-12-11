"use server";
import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_TAG } from "@/lib/public-data";
import { SETTINGS_TAG } from "@/lib/settings";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getT, isLocale, LOCALES, type Locale } from "@/lib/i18n";
import { normalizePhone } from "@/lib/phone";
import { parseNum } from "@/lib/scoring";
import { parseQuestionCsv } from "@/lib/question-import";
import { readImage } from "@/lib/images";
import { audit, canSeeStudent, isAdminRole } from "@/lib/staff";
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

/** Any signed-in, active staff member (administrator or teacher). */
async function staff() {
  const a = await getAdmin();
  if (!a) throw new Error("Not signed in");
  return a;
}
/** Administrators only. */
async function admin() {
  const a = await staff();
  if (!isAdminRole(a)) throw new Error("Forbidden");
  return a;
}
const refresh = (locale: string) => revalidatePath(`/${locale}/admin`, "layout");
/** Courses, teachers and showcase results changed: public pages must show it right away. */
const refreshPublic = () => {
  updateTag(PUBLIC_TAG);
  revalidatePath("/", "layout");
};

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
  if (!a || !a.active || !(await verifyPassword(password, a.passwordHash))) {
    noteFailure(key);
    return { error: t("adm_err") };
  }
  clearFailures(key);
  await db.admin.update({ where: { id: a.id }, data: { lastLoginAt: new Date() } });
  await createSession("ADMIN", a.id);
  await audit(a, "login");
  redirect(`/${locale}/admin${a.mustChangePassword ? "/account" : a.role === "ADMIN" ? "" : "/activity"}`);
}

export async function logoutAdmin(fd: FormData) {
  await destroySession("ADMIN");
  redirect(`/${loc(fd)}/admin/login`);
}

/* ---------- applications ---------- */

const AppStatus = z.enum(["NEW", "CONTACTED", "ENROLLED", "DECLINED"]);

export async function setApplicationStatus(id: string, status: string, locale: string) {
  const a = await admin();
  const app = await db.application.update({ where: { id }, data: { status: AppStatus.parse(status) } });
  await audit(a, "application.status", app.ref, app.status);
  refresh(locale);
}

export async function deleteApplication(id: string, locale: string) {
  const a = await admin();
  const app = await db.application.delete({ where: { id } });
  await audit(a, "application.delete", app.ref, app.name);
  refresh(locale);
}

/** Create (or link) a student account for an application. Returns a temporary password for new accounts. */
export async function applicationToStudent(id: string, locale: string): Promise<PwResult> {
  const a = await admin();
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
  await audit(a, "student.create", s.name, `from ${app.ref}`);
  // No revalidation here: the page refreshes after the admin closes the password dialog.
  void locale;
  return { password, studentId: s.id };
}

/* ---------- students ---------- */

export async function addStudent(_p: PwResult, fd: FormData): Promise<PwResult> {
  const a = await admin();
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
  const groupId = str(fd, "groupId", 40);
  if (groupId && (await db.group.findUnique({ where: { id: groupId } }))) await db.student.update({ where: { id: s.id }, data: { groupId } });
  await audit(a, "student.create", s.name);
  refresh(locale);
  return { password, studentId: s.id };
}

export async function resetStudentPassword(id: string, locale: string): Promise<PwResult> {
  const a = await staff();
  if (!(await canSeeStudent(a, id))) return { error: "Forbidden" };
  const password = tempPassword();
  const st = await db.student.update({ where: { id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } });
  await destroyAllSessions("STUDENT", id);
  await audit(a, "student.password_reset", st.name);
  refresh(locale);
  return { password, studentId: id };
}

export async function deleteStudent(id: string, locale: string) {
  const a = await admin();
  await destroyAllSessions("STUDENT", id);
  const st = await db.student.delete({ where: { id } });
  await audit(a, "student.delete", st.name, st.phone);
  refresh(locale);
  redirect(`/${locale}/admin/students`);
}

/* ---------- courses ---------- */

export async function saveCourse(fd: FormData) {
  const a = await admin();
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
  refreshPublic();
  await audit(a, id ? "course.update" : "course.create", name.en || name.uz);
  refresh(locale);
  revalidatePath(`/${locale}`, "layout");
  redirect(`/${locale}/admin/courses?saved=1`);
}

export async function setCourseActive(id: string, locale: string, active: boolean) {
  await admin();
  await db.course.update({ where: { id }, data: { active } });
  refreshPublic();
  refresh(locale);
}

export async function deleteCourse(id: string, locale: string) {
  const a = await admin();
  const c = await db.course.delete({ where: { id } });
  refreshPublic();
  await audit(a, "course.delete", String((c.name as Record<string, string>)?.en ?? ""));
  refresh(locale);
}

/* ---------- tests ---------- */

export async function saveTest(fd: FormData) {
  const a = await admin();
  const locale = loc(fd);
  const id = str(fd, "id", 40);
  const test = await db.test.update({
    where: { id },
    data: {
      title: fillL(ltext(fd, "title", 120)),
      minutes: Math.max(1, Math.min(300, int(fd, "minutes", 30))),
      published: fd.get("published") === "on",
      useAllQuestions: fd.get("useAll") === "on",
      kind: fd.get("kind") === "PLACEMENT" ? "PLACEMENT" : "MOCK",
      modular: fd.get("modular") === "on",
      rwModuleSize: Math.max(1, Math.min(60, int(fd, "rwModuleSize", 27))),
      rwModuleMin: Math.max(1, Math.min(120, int(fd, "rwModuleMin", 32))),
      mathModuleSize: Math.max(1, Math.min(60, int(fd, "mathModuleSize", 22))),
      mathModuleMin: Math.max(1, Math.min(120, int(fd, "mathModuleMin", 35))),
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
  await audit(a, "test.update", test.slug);
  refresh(locale);
  redirect(`/${locale}/admin/tests?saved=1`);
}

export async function createTest(fd: FormData) {
  const a = await admin();
  const locale = loc(fd);
  const max = await db.test.aggregate({ _max: { sortOrder: true } });
  const test = await db.test.create({
    data: {
      slug: `test-${Date.now().toString(36)}`,
      kind: "MOCK",
      title: { uz: "Yangi test", en: "New test", ru: "Новый тест" },
      minutes: 30,
      published: false,
      sortOrder: (max._max.sortOrder ?? 0) + 1,
    },
  });
  await audit(a, "test.create", test.slug);
  refresh(locale);
  redirect(`/${locale}/admin/tests/${test.id}`);
}

/* ---------- questions ---------- */

export async function saveQuestion(_p: FormState, fd: FormData): Promise<FormState> {
  const a = await staff();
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
    const img = await readImage(file, 2 * 1024 * 1024);
    if (!img) return { error: t("err_img") };
    const asset = await db.asset.create({ data: { mime: img.mime, size: img.size, data: img.data } });
    data.imageId = asset.id;
  } else if (fd.get("removeImage") === "1") data.imageId = null;
  let qid = id;
  if (id) await db.question.update({ where: { id }, data });
  else qid = (await db.question.create({ data })).id;
  await audit(a, id ? "question.update" : "question.create", qid, stem.slice(0, 80));
  // Optionally add a new question to tests that use a hand-picked list (administrators only).
  if (!id && isAdminRole(a)) {
    const add = fd.getAll("addTo").map(String);
    for (const testId of add) {
      const max = await db.testQuestion.aggregate({ where: { testId }, _max: { position: true } });
      await db.testQuestion.create({ data: { testId, questionId: qid, position: (max._max.position ?? -1) + 1 } });
    }
  }
  refresh(locale);
  redirect(`/${locale}/admin/questions?saved=1`);
}

export async function setQuestionActive(id: string, active: boolean, locale: string) {
  const a = await staff();
  await db.question.update({ where: { id }, data: { active } });
  await audit(a, active ? "question.restore" : "question.archive", id);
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
  refreshPublic();
  refresh(locale);
  revalidatePath(`/${locale}`, "layout");
}

export async function deleteTeacher(id: string, locale: string) {
  await admin();
  await db.teacher.delete({ where: { id } });
  refreshPublic();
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
  refreshPublic();
  refresh(locale);
}

export async function deleteResult(id: string, locale: string) {
  await admin();
  await db.showcaseResult.delete({ where: { id } });
  refreshPublic();
  refresh(locale);
}

/* ---------- settings ---------- */

const HEX = /^#[0-9a-fA-F]{6}$/;

export async function saveSettings(fd: FormData) {
  const a = await admin();
  const locale = loc(fd);
  const back = (q: string) => redirect(`/${locale}/admin/settings?${q}`);
  const cur = await db.settings.findUnique({ where: { id: 1 } });
  const reset = fd.get("reset_colors") === "on";
  const accentColor = reset ? "#F5B800" : str(fd, "accent", 7) || "#F5B800";
  const inkColor = reset ? "#0F1B33" : str(fd, "ink", 7) || "#0F1B33";
  if (!HEX.test(accentColor) || !HEX.test(inkColor)) back("err=color");
  let logoId = cur?.logoId ?? null;
  const oldLogo = logoId;
  const file = fd.get("logo");
  if (file instanceof File && file.size > 0) {
    const img = await readImage(file, 1024 * 1024, false);
    if (!img) back("err=logo");
    logoId = (await db.asset.create({ data: { mime: img!.mime, size: img!.size, data: img!.data } })).id;
  } else if (fd.get("logo_rm") === "on") logoId = null;
  const card = str(fd, "card", 40).replace(/\D/g, "");
  const data = {
    name: str(fd, "name", 80) || "A+ Academy",
    phone: str(fd, "phone", 60),
    hours: str(fd, "hours", 60),
    address: ltext(fd, "addr", 200),
    announce: ltext(fd, "ann", 300),
    showAnnounce: fd.get("show") === "on",
    logoId,
    accentColor: accentColor.toUpperCase(),
    inkColor: inkColor.toUpperCase(),
    payCard: card.length >= 16 && card.length <= 19 ? card : "",
    payCardHolder: str(fd, "card_holder", 80),
    payCardBank: str(fd, "card_bank", 80),
    payNote: ltext(fd, "paynote", 400),
  };
  await db.settings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  if (oldLogo && oldLogo !== logoId) await db.asset.deleteMany({ where: { id: oldLogo } });
  await audit(a, "settings.update");
  updateTag(SETTINGS_TAG);
  revalidatePath("/", "layout");
  back("saved=1");
}

/* ---------- bulk question import ---------- */

export type ImportState = { error?: string; rows?: { row: number; msg: string }[] };

export async function importQuestions(_p: ImportState, fd: FormData): Promise<ImportState> {
  const a = await staff();
  const locale = loc(fd);
  const t = getT(locale);
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: t("imp_empty") };
  if (file.size > 3 * 1024 * 1024) return { error: t("imp_empty") };
  const { questions, errors } = parseQuestionCsv(await file.text());
  if (errors.length) return { rows: errors.slice(0, 50) };
  if (!questions.length) return { error: t("imp_empty") };
  const addTo = isAdminRole(a) ? fd.getAll("addTo").map(String).filter(Boolean) : [];
  await db.$transaction(async (tx) => {
    const ids: string[] = [];
    for (const q of questions) ids.push((await tx.question.create({ data: q })).id);
    for (const testId of addTo) {
      const max = await tx.testQuestion.aggregate({ where: { testId }, _max: { position: true } });
      let pos = (max._max.position ?? -1) + 1;
      await tx.testQuestion.createMany({ data: ids.map((questionId) => ({ testId, questionId, position: pos++ })) });
    }
  });
  await audit(a, "question.import", `${questions.length}`);
  refresh(locale);
  redirect(`/${locale}/admin/questions?imported=${questions.length}`);
}

/* ---------- groups ---------- */

export async function saveGroup(fd: FormData) {
  const a = await admin();
  const locale = loc(fd);
  const id = str(fd, "id", 40);
  const name = str(fd, "name", 80);
  if (!name) redirect(`/${locale}/admin/groups${id ? "/" + id : ""}?err=1`);
  const courseId = str(fd, "courseId", 40) || null;
  const teacherId = str(fd, "teacherId", 40) || null;
  const data = {
    name,
    schedule: str(fd, "schedule", 80),
    active: id ? fd.get("active") === "on" : true,
    courseId: courseId && (await db.course.findUnique({ where: { id: courseId } })) ? courseId : null,
    teacherId: teacherId && (await db.admin.findUnique({ where: { id: teacherId } })) ? teacherId : null,
  };
  const g = id ? await db.group.update({ where: { id }, data }) : await db.group.create({ data });
  await audit(a, id ? "group.update" : "group.create", g.name);
  refresh(locale);
  redirect(`/${locale}/admin/groups/${g.id}?saved=1`);
}

export async function deleteGroup(id: string, locale: string) {
  const a = await admin();
  const g = await db.group.delete({ where: { id } });
  await audit(a, "group.delete", g.name);
  refresh(locale);
  redirect(`/${locale}/admin/groups`);
}

/** Put a student into a group, or take them out (groupId empty). */
export async function setStudentGroup(fd: FormData) {
  const a = await admin();
  const locale = loc(fd);
  const studentId = str(fd, "studentId", 40);
  const groupId = str(fd, "groupId", 40) || null;
  const g = groupId ? await db.group.findUnique({ where: { id: groupId } }) : null;
  if (groupId && !g) return;
  const s = await db.student.update({ where: { id: studentId }, data: { groupId } });
  await audit(a, "student.group", s.name, g?.name ?? "—");
  refresh(locale);
}

/* ---------- staff accounts ---------- */

const activeAdmins = (exceptId: string) => db.admin.count({ where: { role: "ADMIN", active: true, id: { not: exceptId } } });

export async function createStaff(_p: PwResult, fd: FormData): Promise<PwResult> {
  const a = await admin();
  const locale = loc(fd);
  const t = getT(locale);
  const name = str(fd, "name", 120);
  const email = str(fd, "email", 200).toLowerCase();
  const role = fd.get("role") === "ADMIN" ? "ADMIN" : "TEACHER";
  if (name.length < 2) return { error: t("err_name") };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: t("err_email") };
  if (await db.admin.findUnique({ where: { email } })) return { error: t("err_email_taken") };
  const password = tempPassword();
  const s = await db.admin.create({ data: { name, email, role, passwordHash: await hashPassword(password), mustChangePassword: true } });
  await audit(a, "staff.create", email, role);
  refresh(locale);
  return { password, studentId: s.id };
}

export async function resetStaffPassword(id: string, locale: string): Promise<PwResult> {
  const a = await admin();
  const password = tempPassword();
  const s = await db.admin.update({ where: { id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } });
  await destroyAllSessions("ADMIN", id);
  await audit(a, "staff.password_reset", s.email);
  refresh(locale);
  return { password, studentId: id };
}

export async function setStaffActive(id: string, locale: string, active: boolean) {
  const a = await admin();
  if (id === a.id) return;
  const target = await db.admin.findUnique({ where: { id } });
  if (!target) return;
  if (!active && target.role === "ADMIN" && (await activeAdmins(id)) === 0) return;
  await db.admin.update({ where: { id }, data: { active } });
  if (!active) await destroyAllSessions("ADMIN", id);
  await audit(a, active ? "staff.enable" : "staff.disable", target.email);
  refresh(locale);
}

export async function setStaffRole(fd: FormData) {
  const a = await admin();
  const locale = loc(fd);
  const id = str(fd, "id", 40);
  const role = fd.get("role") === "ADMIN" ? "ADMIN" : "TEACHER";
  if (id === a.id) return;
  const target = await db.admin.findUnique({ where: { id } });
  if (!target || target.role === role) return;
  if (role === "TEACHER" && (await activeAdmins(id)) === 0) return;
  await db.admin.update({ where: { id }, data: { role } });
  await audit(a, "staff.role", target.email, role);
  refresh(locale);
}

/** A staff member changes their own password. */
export async function changeStaffPassword(_p: FormState, fd: FormData): Promise<FormState> {
  const a = await staff();
  const locale = loc(fd);
  const t = getT(locale);
  const cur = String(fd.get("current") || "");
  const pw = String(fd.get("password") || "");
  if (!(await verifyPassword(cur, a.passwordHash))) return { error: t("pw_wrong") };
  if (pw.length < 10) return { error: t("acc_min") };
  if (pw !== String(fd.get("password2") || "")) return { error: t("err_pw_match") };
  await db.admin.update({ where: { id: a.id }, data: { passwordHash: await hashPassword(pw), mustChangePassword: false } });
  await destroyAllSessions("ADMIN", a.id);
  await createSession("ADMIN", a.id);
  await audit(a, "staff.password_change");
  refresh(locale);
  redirect(`/${locale}/admin?pw=1`);
}

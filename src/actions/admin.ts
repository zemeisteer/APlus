"use server";
import { dummyHash, needsRehash } from "@/lib/password";
import { redirect } from "next/navigation";
import { pickPosition, pickSubjects } from "@/lib/teacher-meta";
import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_TAG } from "@/lib/public-data";
import { DEFAULT_SETTINGS, SETTINGS_TAG } from "@/lib/settings";
import { z } from "zod";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getT, isLocale, LOCALES, type Locale } from "@/lib/i18n";
import { normalizePhone } from "@/lib/phone";
import { parseNum } from "@/lib/scoring";
import { parseQuestionCsv } from "@/lib/question-import";
import { readImage } from "@/lib/images";
import { parseDays, validTime } from "@/lib/schedule";
import { audit, can, canSeeStudent, homePath, isAdminRole, isOffice, type Area } from "@/lib/staff";
import {
  createSession, destroyAllSessions, destroyOtherSessions, destroySession, getAdmin, hashPassword,
  tempPassword, verifyPassword,
} from "@/lib/auth";
import { clientIp, overLimit, resetLimit, type LimitName } from "@/lib/rate-limit";
import { deviceRemembered, startChallenge } from "@/lib/two-factor";
import { finishStaffLogin } from "@/lib/staff-login";

export type FormState = { error?: string; ok?: string; twofa?: boolean };
export type PwResult = { password?: string; error?: string; studentId?: string; ok?: boolean; login?: string };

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

/** Any signed-in, active staff member. */
async function staff() {
  const a = await getAdmin();
  if (!a) throw new Error("Not signed in");
  return a;
}
/** Staff whose role includes this admin area (checked on the server for every action). */
async function need(area: Area) {
  const a = await staff();
  if (!can(a, area)) throw new Error("Forbidden");
  return a;
}
/** Administrators and managers: office work on students, groups and leads. */
async function office() {
  const a = await staff();
  if (!isOffice(a)) throw new Error("Forbidden");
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
  const ip = await clientIp();
  const keys: [LimitName, string][] = [["signinPair", `a:${email}:${ip}`], ["signinAccount", `a:${email}`]];
  if (await overLimit(...keys, ["signinIp", ip])) return { error: t("err_too_many") };
  const a = await db.admin.findUnique({ where: { email } });
  const ok = await verifyPassword(password, a?.passwordHash ?? (await dummyHash())); // same time for unknown emails
  if (!a || !a.active || !ok) return { error: t("adm_err") };
  // Success forgets this account's count, never the IP's.
  await resetLimit(...keys);
  // An old-format hash is replaced now that the password is known.
  if (needsRehash(a.passwordHash)) await db.admin.update({ where: { id: a.id }, data: { passwordHash: await hashPassword(password) } });
  // With 2FA on, the password alone opens nothing: a code from the app comes next (unless this device is remembered).
  if (a.totpEnabledAt && !(await deviceRemembered(a))) {
    await startChallenge(a.id);
    return { twofa: true };
  }
  return finishStaffLogin(a, locale);
}

export async function logoutAdmin(fd: FormData) {
  await destroySession("ADMIN");
  redirect(`/${loc(fd)}/admin/login`);
}

/* ---------- applications ---------- */

const AppStatus = z.enum(["NEW", "CONTACTED", "ENROLLED", "DECLINED"]);
const AppSource = z.enum(["WEBSITE", "PHONE", "INSTAGRAM", "TELEGRAM", "WALK_IN", "OTHER"]);
const Grades = ["g9", "g10", "g11", "g_grad", "g_other"] as const;
const Times = ["time_m", "time_a", "time_e"] as const;

export async function setApplicationStatus(id: string, status: string, locale: string) {
  const a = await need("applications");
  const app = await db.application.update({ where: { id }, data: { status: AppStatus.parse(status) } });
  await audit(a, "application.status", app.ref, app.status);
  refresh(locale);
}

export async function deleteApplication(id: string, locale: string) {
  const a = await need("applications");
  const app = await db.application.delete({ where: { id } });
  await audit(a, "application.delete", app.ref, app.name);
  refresh(locale);
}

/** A lead that came by phone, Instagram, Telegram or in person, entered by staff. */
export async function addApplication(_p: FormState, fd: FormData): Promise<FormState> {
  const a = await need("applications");
  const locale = loc(fd);
  const t = getT(locale);
  const name = str(fd, "name", 120);
  const phone = normalizePhone(str(fd, "phone", 40));
  if (name.length < 2) return { error: t("err_name") };
  if (!phone) return { error: t("err_phone") };
  const courseId = str(fd, "courseId", 40);
  const course = courseId ? await db.course.findUnique({ where: { id: courseId }, select: { id: true } }) : null;
  const ref = await db.$transaction(async (tx) => {
    const s = await tx.settings.upsert({
      where: { id: 1 },
      create: { ...DEFAULT_SETTINGS, appCounter: DEFAULT_SETTINGS.appCounter + 1 },
      update: { appCounter: { increment: 1 } },
    });
    const ref = "A-" + s.appCounter;
    const existing = await tx.student.findUnique({ where: { phone }, select: { id: true } });
    await tx.application.create({
      data: {
        ref, name, phone,
        grade: z.enum(Grades).catch("g_other").parse(fd.get("grade")),
        time: z.enum(Times).catch("time_a").parse(fd.get("time")),
        source: AppSource.catch("PHONE").parse(fd.get("source")),
        status: AppStatus.catch("NEW").parse(fd.get("status")),
        note: str(fd, "note", 1000),
        courseId: course?.id ?? null,
        studentId: existing?.id ?? null,
      },
    });
    return ref;
  });
  await audit(a, "application.create", ref, name);
  refresh(locale);
  return { ok: ref };
}

/** Create (or link) a student account for an application. Returns a temporary password for new accounts. */
export async function applicationToStudent(id: string, locale: string): Promise<PwResult> {
  const a = await need("applications");
  if (!can(a, "students")) return { error: "Forbidden" };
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
    data: {
      name: app.name, phone: app.phone, grade: app.grade, passwordHash: await hashPassword(password), mustChangePassword: true,
      notes: app.note,
    },
  });
  await db.application.updateMany({ where: { phone: app.phone }, data: { studentId: s.id } });
  await db.application.update({ where: { id }, data: { status: "ENROLLED" } });
  await audit(a, "student.create", s.name, `from ${app.ref}`);
  // No revalidation here: the page refreshes after the admin closes the password dialog.
  return { password, studentId: s.id, login: s.phone };
}

/* ---------- students ---------- */

const score = (fd: FormData, k: string): number | null => {
  const raw = str(fd, k, 8);
  if (!raw) return null;
  const n = Math.round(Number(raw));
  return Number.isFinite(n) && n >= 400 && n <= 1600 ? n : NaN;
};

/** Creates a student (returns a temporary password) or saves an existing one's details. */
export async function saveStudent(_p: PwResult, fd: FormData): Promise<PwResult> {
  const a = await office();
  const locale = loc(fd);
  const t = getT(locale);
  const id = str(fd, "id", 40);
  const name = str(fd, "name", 120);
  const phone = normalizePhone(str(fd, "phone", 40));
  if (name.length < 2) return { error: t("err_name") };
  if (!phone) return { error: t("err_phone") };
  const parentRaw = str(fd, "parentPhone", 40);
  const parentPhone = parentRaw ? normalizePhone(parentRaw) : "";
  if (parentPhone === null) return { error: `${t("fld_parent_phone")}: ${t("err_phone")}` };
  const placementScore = score(fd, "placementScore");
  const target = score(fd, "targetScore");
  if (Number.isNaN(placementScore) || Number.isNaN(target)) return { error: t("io_e_score") };
  const other = await db.student.findUnique({ where: { phone }, select: { id: true } });
  if (other && other.id !== id) return { error: t("err_phone_taken") };
  const groupIds = (await db.group.findMany({ where: { id: { in: fd.getAll("groups").map(String) } }, select: { id: true } })).map((g) => g.id);
  const data = {
    name, phone, parentPhone,
    school: str(fd, "school", 160),
    grade: (Grades as readonly string[]).includes(str(fd, "grade")) ? str(fd, "grade") : "",
    placementScore,
    targetScore: target ?? 1400,
    notes: str(fd, "notes", 2000),
  };
  if (id) {
    const s = await db.student.update({ where: { id }, data });
    await db.$transaction([
      db.studentGroup.deleteMany({ where: { studentId: id, groupId: { notIn: groupIds } } }),
      db.studentGroup.createMany({ data: groupIds.map((groupId) => ({ studentId: id, groupId })), skipDuplicates: true }),
    ]);
    await audit(a, "student.update", s.name);
    refresh(locale);
    return { ok: true, studentId: id };
  }
  const password = tempPassword();
  const s = await db.student.create({
    data: { ...data, passwordHash: await hashPassword(password), mustChangePassword: true, groups: { create: groupIds.map((groupId) => ({ groupId })) } },
  });
  await db.application.updateMany({ where: { phone, studentId: null }, data: { studentId: s.id } });
  await audit(a, "student.create", s.name);
  refresh(locale);
  return { password, studentId: s.id, login: s.phone };
}

export async function resetStudentPassword(id: string, locale: string): Promise<PwResult> {
  const a = await need("students");
  if (!(await canSeeStudent(a, id))) return { error: "Forbidden" };
  const password = tempPassword();
  const st = await db.student.update({ where: { id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } });
  await destroyAllSessions("STUDENT", id);
  await audit(a, "student.password_reset", st.name);
  refresh(locale);
  return { password, studentId: id, login: st.phone };
}

export async function deleteStudent(id: string, locale: string) {
  const a = await admin();
  await destroyAllSessions("STUDENT", id);
  const st = await db.student.delete({ where: { id } });
  await audit(a, "student.delete", st.name, st.phone);
  refresh(locale);
  redirect(`/${locale}/admin/students?deleted=1`);
}

/* ---------- courses ---------- */

export async function saveCourse(fd: FormData) {
  const a = await need("courses");
  const locale = loc(fd);
  const id = str(fd, "id", 40);
  const name = fillL(ltext(fd, "n", 120));
  if (!name.uz) redirect(`/${locale}/admin/courses/${id || "new"}?err=1`);
  const days = parseDays(fd.getAll("day"));
  const data = {
    name,
    desc: ltext(fd, "d", 1000),
    target: str(fd, "target", 40),
    months: Math.max(1, int(fd, "months", 1)),
    days: days.length ? days : [1, 3, 5],
    time: validTime(str(fd, "time")) ? str(fd, "time") : "15:00",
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
  await need("courses");
  await db.course.update({ where: { id }, data: { active } });
  refreshPublic();
  refresh(locale);
}

export async function deleteCourse(id: string, locale: string) {
  const a = await need("courses");
  const c = await db.course.delete({ where: { id } });
  refreshPublic();
  await audit(a, "course.delete", String((c.name as Record<string, string>)?.en ?? ""));
  refresh(locale);
}

/* ---------- tests ---------- */

const Diff = z.enum(["EASY", "MEDIUM", "HARD"]);

export async function saveTest(fd: FormData) {
  const a = await need("tests");
  const locale = loc(fd);
  const id = str(fd, "id", 40);
  const useAll = fd.get("source") ? fd.get("source") === "bank" : fd.get("useAll") === "on";
  const bankDifficulties = [...new Set(fd.getAll("bankDiff").map((d) => Diff.safeParse(d)).filter((r) => r.success).map((r) => r.data!))];
  const bankTopics = [...new Set(fd.getAll("bankTopic").map((x) => String(x).trim().slice(0, 80)).filter(Boolean))];
  const test = await db.test.update({
    where: { id },
    data: {
      title: fillL(ltext(fd, "title", 120)),
      minutes: Math.max(1, Math.min(300, int(fd, "minutes", 30))),
      published: fd.get("published") === "on",
      useAllQuestions: useAll,
      bankDifficulties: bankDifficulties.length === 3 ? [] : bankDifficulties,
      bankTopics,
      kind: fd.get("kind") === "PLACEMENT" ? "PLACEMENT" : "MOCK",
      modular: fd.get("modular") === "on",
      rwModuleSize: Math.max(1, Math.min(60, int(fd, "rwModuleSize", 27))),
      rwModuleMin: Math.max(1, Math.min(120, int(fd, "rwModuleMin", 32))),
      mathModuleSize: Math.max(1, Math.min(60, int(fd, "mathModuleSize", 22))),
      mathModuleMin: Math.max(1, Math.min(120, int(fd, "mathModuleMin", 35))),
    },
  });
  const picked = fd.getAll("q").map(String);
  if (!useAll && fd.get("pickedSent") === "1") {
    const valid = await db.question.findMany({ where: { id: { in: picked }, draft: false }, select: { id: true, section: true, createdAt: true }, orderBy: { createdAt: "asc" } });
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
  const a = await need("tests");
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
  const a = await need("questions");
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
  const topic = str(fd, "topic", 80);
  if (!topic) return { error: t("q_topic_req") };
  const difficulty = Diff.catch("MEDIUM").parse(fd.get("difficulty"));
  const data: Prisma.QuestionUncheckedUpdateInput & Prisma.QuestionUncheckedCreateInput = {
    section, type, stem, options, answer, difficulty, topic,
    passage: str(fd, "passage", 4000), explanation: fillL(ltext(fd, "ex", 2000)),
  };
  // Saving a draft from its edit page also approves it.
  if (fd.get("approve") === "1") data.draft = false;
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
  // Optionally add a new question to tests that use a hand-picked list (staff who manage tests only).
  if (!id && can(a, "tests")) {
    const add = fd.getAll("addTo").map(String);
    for (const testId of add) {
      const max = await db.testQuestion.aggregate({ where: { testId }, _max: { position: true } });
      await db.testQuestion.create({ data: { testId, questionId: qid, position: (max._max.position ?? -1) + 1 } });
    }
  }
  refresh(locale);
  redirect(`/${locale}/admin/questions?saved=1${fd.get("back") === "drafts" ? "&s=drafts" : ""}`);
}

export async function setQuestionActive(id: string, active: boolean, locale: string) {
  const a = await need("questions");
  await db.question.update({ where: { id }, data: { active } });
  await audit(a, active ? "question.restore" : "question.archive", id);
  refresh(locale);
}

/** Draft (AI-made) questions enter the bank only when staff approve them. */
export async function approveQuestions(ids: string[], locale: string) {
  const a = await need("questions");
  const r = await db.question.updateMany({ where: { id: { in: ids.slice(0, 500) }, draft: true }, data: { draft: false } });
  await audit(a, "question.approve", `${r.count}`);
  refresh(locale);
  return r.count;
}

export async function deleteDraft(id: string, locale: string) {
  const a = await need("questions");
  await db.question.deleteMany({ where: { id, draft: true } });
  await audit(a, "question.draft_delete", id);
  refresh(locale);
}

/* ---------- site content ---------- */

export async function saveTeacher(_p: FormState, fd: FormData): Promise<FormState> {
  const a = await need("content");
  const locale = loc(fd);
  const t = getT(locale);
  const id = str(fd, "id", 40);
  const name = str(fd, "name", 120);
  if (name.length < 2) return { error: t("err_name") };
  const cur = id ? await db.teacher.findUnique({ where: { id } }) : null;
  let photoId = cur?.photoId ?? null;
  const file = fd.get("photo");
  if (file instanceof File && file.size > 0) {
    const img = await readImage(file, 2 * 1024 * 1024, false);
    if (!img) return { error: t("err_img") };
    photoId = (await db.asset.create({ data: { mime: img.mime, size: img.size, data: img.data } })).id;
  } else if (fd.get("photo_rm") === "on") photoId = null;
  const subjects = pickSubjects(fd.getAll("subjects"));
  if (!subjects.length) return { error: t("tch_err_subj") };
  // Section scores are optional (0 = not shown); when given they must be real SAT section scores.
  const sec = (k: string) => { const v = int(fd, k, 0); return v ? Math.max(200, Math.min(800, Math.round(v / 10) * 10)) : 0; };
  const rwScore = sec("rwScore");
  const mathScore = sec("mathScore");
  const data = {
    name,
    role: subjects[0],
    subjects,
    position: pickPosition(fd.get("position")),
    rwScore,
    mathScore,
    years: Math.max(0, Math.min(60, int(fd, "years"))),
    satScore: rwScore && mathScore ? rwScore + mathScore : Math.max(0, Math.min(1600, int(fd, "satScore", 0))),
    students: Math.max(0, Math.min(100000, int(fd, "students"))),
    hue: Math.max(0, Math.min(360, int(fd, "hue", 200))),
    sortOrder: int(fd, "sortOrder"),
    photoId,
    active: true,
  };
  if (id) await db.teacher.update({ where: { id }, data });
  else await db.teacher.create({ data });
  if (cur?.photoId && cur.photoId !== photoId) await db.asset.deleteMany({ where: { id: cur.photoId } });
  await audit(a, id ? "teacher.update" : "teacher.create", name);
  refreshPublic();
  refresh(locale);
  revalidatePath(`/${locale}`, "layout");
  return { ok: t("toast_saved") };
}

export async function deleteTeacher(id: string, locale: string) {
  const a = await need("content");
  const x = await db.teacher.delete({ where: { id } });
  if (x.photoId) await db.asset.deleteMany({ where: { id: x.photoId } });
  await audit(a, "teacher.delete", x.name);
  refreshPublic();
  refresh(locale);
}

export async function saveResult(_p: FormState, fd: FormData): Promise<FormState> {
  const a = await need("content");
  const locale = loc(fd);
  const t = getT(locale);
  const id = str(fd, "id", 40);
  const name = str(fd, "name", 120);
  if (name.length < 2) return { error: t("err_name") };
  const rw = Math.max(200, Math.min(800, Math.round(int(fd, "rw", 200) / 10) * 10));
  const math = Math.max(200, Math.min(800, Math.round(int(fd, "math", 200) / 10) * 10));
  const year = Math.max(2000, Math.min(new Date().getFullYear() + 1, int(fd, "year", new Date().getFullYear())));
  const cur = id ? await db.showcaseResult.findUnique({ where: { id } }) : null;
  if (id && !cur) return { error: t("err_generic") };
  let certId = cur?.certId ?? null;
  const file = fd.get("cert");
  if (file instanceof File && file.size > 0) {
    const img = await readImage(file, 5 * 1024 * 1024, false);
    if (!img) return { error: t("pay_err_img") };
    certId = (await db.asset.create({ data: { mime: img.mime, size: img.size, data: img.data } })).id;
  } else if (fd.get("cert_rm") === "on") certId = null;
  const data = { name, rw, math, total: rw + math, year, note: str(fd, "note", 160), certId };
  if (cur) await db.showcaseResult.update({ where: { id: cur.id }, data });
  else await db.showcaseResult.create({ data });
  if (cur?.certId && cur.certId !== certId) await db.asset.deleteMany({ where: { id: cur.certId } });
  await audit(a, cur ? "result.update" : "result.create", `${name} ${rw + math}`);
  refreshPublic();
  refresh(locale);
  return { ok: t("toast_saved") };
}

export async function deleteResult(id: string, locale: string) {
  const a = await need("content");
  const x = await db.showcaseResult.delete({ where: { id } });
  if (x.certId) await db.asset.deleteMany({ where: { id: x.certId } });
  await audit(a, "result.delete", x.name);
  refreshPublic();
  refresh(locale);
}

/* ---------- settings ---------- */

const HEX = /^#[0-9a-fA-F]{6}$/;

/** "@name", "name" or a profile link → the bare handle (only safe characters), else "". */
function socialHandle(v: string, ok: RegExp, host: string): string {
  const h = v.trim().replace(new RegExp(`^(https?://)?(www\\.)?${host.replace(".", "\\.")}/`, "i"), "").replace(/^@/, "").replace(/[/?#].*$/, "");
  return ok.test(h) ? h : "";
}

export async function saveSettings(fd: FormData) {
  const a = await need("settings");
  const locale = loc(fd);
  const tab = str(fd, "tab", 20).replace(/[^a-z]/g, "");
  const back = (q: string) => redirect(`/${locale}/admin/settings?${q}${tab ? `&tab=${tab}` : ""}`);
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
    tagline: ltext(fd, "tag", 120),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(fd, "email", 120)) ? str(fd, "email", 120).toLowerCase() : "",
    telegram: socialHandle(str(fd, "telegram", 120), /^[A-Za-z0-9_]{4,32}$/, "t.me"),
    instagram: socialHandle(str(fd, "instagram", 120), /^[A-Za-z0-9._]{1,30}$/, "instagram.com"),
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
  const a = await need("questions");
  const locale = loc(fd);
  const t = getT(locale);
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: t("imp_empty") };
  if (file.size > 3 * 1024 * 1024) return { error: t("imp_empty") };
  const { questions, errors } = parseQuestionCsv(await file.text());
  if (errors.length) return { rows: errors.slice(0, 50) };
  if (!questions.length) return { error: t("imp_empty") };
  const addTo = can(a, "tests") ? fd.getAll("addTo").map(String).filter(Boolean) : [];
  await db.$transaction(async (tx) => {
    const ids: string[] = [];
    for (const q of questions) ids.push((await tx.question.create({ data: { ...q, topic: q.topic || "General" } })).id);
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
  const a = await office();
  const locale = loc(fd);
  const id = str(fd, "id", 40);
  const name = str(fd, "name", 80);
  if (!name) redirect(`/${locale}/admin/groups${id ? "/" + id : ""}?err=1`);
  const courseId = str(fd, "courseId", 40) || null;
  const teacherId = str(fd, "teacherId", 40) || null;
  const time = str(fd, "time", 5);
  const endTime = str(fd, "endTime", 5);
  const data = {
    name,
    days: parseDays(fd.getAll("day")),
    time: validTime(time) ? time : "",
    endTime: validTime(endTime) ? endTime : "",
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
  const a = await office();
  const g = await db.group.delete({ where: { id } });
  await audit(a, "group.delete", g.name);
  refresh(locale);
  redirect(`/${locale}/admin/groups?deleted=1`);
}

/** Put students into a group (several at once). */
export async function addToGroup(groupId: string, studentIds: string[], locale: string) {
  const a = await office();
  const g = await db.group.findUnique({ where: { id: groupId } });
  if (!g) return 0;
  const ok = await db.student.findMany({ where: { id: { in: studentIds.slice(0, 500) } }, select: { id: true, name: true } });
  await db.studentGroup.createMany({ data: ok.map((s) => ({ studentId: s.id, groupId })), skipDuplicates: true });
  for (const s of ok) await audit(a, "student.group", s.name, g.name);
  refresh(locale);
  return ok.length;
}

export async function removeFromGroup(groupId: string, studentId: string, locale: string) {
  const a = await office();
  const r = await db.studentGroup.deleteMany({ where: { groupId, studentId } });
  if (r.count) {
    const [s, g] = await Promise.all([db.student.findUnique({ where: { id: studentId } }), db.group.findUnique({ where: { id: groupId } })]);
    await audit(a, "student.ungroup", s?.name ?? studentId, g?.name ?? groupId);
  }
  refresh(locale);
}

/* ---------- staff accounts ---------- */

const StaffRole = z.enum(["ADMIN", "MANAGER", "TEACHER"]);
const activeAdmins = (exceptId: string) => db.admin.count({ where: { role: "ADMIN", active: true, id: { not: exceptId } } });

export async function createStaff(_p: PwResult, fd: FormData): Promise<PwResult> {
  const a = await need("staff");
  const locale = loc(fd);
  const t = getT(locale);
  const name = str(fd, "name", 120);
  const email = str(fd, "email", 200).toLowerCase();
  const role = StaffRole.catch("TEACHER").parse(fd.get("role"));
  if (name.length < 2) return { error: t("err_name") };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: t("err_email") };
  if (await db.admin.findUnique({ where: { email } })) return { error: t("err_email_taken") };
  const password = tempPassword();
  const s = await db.admin.create({ data: { name, email, role, passwordHash: await hashPassword(password), mustChangePassword: true } });
  await audit(a, "staff.create", email, role);
  refresh(locale);
  return { password, studentId: s.id, login: s.email };
}

export async function resetStaffPassword(id: string, locale: string): Promise<PwResult> {
  const a = await need("staff");
  const password = tempPassword();
  const s = await db.admin.update({ where: { id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } });
  await destroyAllSessions("ADMIN", id);
  await audit(a, "staff.password_reset", s.email);
  refresh(locale);
  return { password, studentId: id, login: s.email };
}

/* ---------- sessions ---------- */

/** Ends one of my own sessions (another device). */
export async function endMySession(id: string, locale: string) {
  const a = await staff();
  await db.session.deleteMany({ where: { id, kind: "ADMIN", userId: a.id } });
  await audit(a, "session.end");
  refresh(locale);
}

/** Ends all my sessions except this one. */
export async function endMyOtherSessions(locale: string) {
  const a = await staff();
  const n = await destroyOtherSessions("ADMIN", a.id);
  await audit(a, "session.end_others", "", String(n));
  refresh(locale);
}

/** An admin signs a staff member out on every device. */
export async function endStaffSessions(id: string, locale: string) {
  const a = await need("staff");
  if (id === a.id) return;
  const target = await db.admin.findUnique({ where: { id }, select: { email: true } });
  if (!target) return;
  await destroyAllSessions("ADMIN", id);
  await audit(a, "staff.sign_out", target.email);
  refresh(locale);
}

export async function setStaffActive(id: string, locale: string, active: boolean) {
  const a = await need("staff");
  if (id === a.id) return;
  const target = await db.admin.findUnique({ where: { id } });
  if (!target) return;
  if (!active && target.role === "ADMIN" && (await activeAdmins(id)) === 0) return;
  await db.admin.update({ where: { id }, data: { active } });
  if (!active) await destroyAllSessions("ADMIN", id);
  await audit(a, active ? "staff.enable" : "staff.disable", target.email);
  refresh(locale);
}

export async function setStaffRole(id: string, roleRaw: string, locale: string): Promise<FormState> {
  const a = await need("staff");
  const t = getT(isLocale(locale) ? locale : "uz");
  const role = StaffRole.parse(roleRaw);
  if (id === a.id) return { error: "self" };
  const target = await db.admin.findUnique({ where: { id } });
  if (!target || target.role === role) return {};
  if (target.role === "ADMIN" && (await activeAdmins(id)) === 0) return { error: t("err_last_admin") };
  await db.admin.update({ where: { id }, data: { role } });
  // New rights apply on the next page load; their open pages are re-checked on the server anyway.
  await audit(a, "staff.role", target.email, role);
  refresh(locale);
  return { ok: t("stf_role_saved") };
}

/* ---------- my account ---------- */

/** A staff member changes their own name and email. */
export async function updateMyProfile(_p: FormState, fd: FormData): Promise<FormState> {
  const a = await staff();
  const locale = loc(fd);
  const t = getT(locale);
  const name = str(fd, "name", 120);
  const email = str(fd, "email", 200).toLowerCase();
  if (name.length < 2) return { error: t("err_name") };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: t("err_email") };
  const other = await db.admin.findUnique({ where: { email } });
  if (other && other.id !== a.id) return { error: t("err_email_taken") };
  await db.admin.update({ where: { id: a.id }, data: { name, email } });
  await audit(a, "staff.profile", email, a.email !== email ? `was ${a.email}` : "");
  refresh(locale);
  return { ok: t("acc_saved_profile") };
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
  redirect(`/${locale}/admin${homePath(a.role) || ""}?pw=1`);
}

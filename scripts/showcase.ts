/**
 * Fills a demonstration site with sample courses, staff, groups, students, test results, payments and applications.
 *
 *   npx tsx scripts/showcase.ts            fill (running it again replaces the sample rows)
 *   npx tsx scripts/showcase.ts --remove   delete every sample row
 *
 * Unlike the development seed it is safe on a public address: sample accounts have no usable password. Only one
 * student can sign in, with a random password printed here once. Every sample row has an id starting with "demo-",
 * so removing them never touches real data. Sample phones use +998 00, which belongs to nobody.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { addDays, dayKey, DAY_MS, keyToDate, weekday } from "../src/lib/dates";
import { hashPassword } from "../src/lib/password";
import { gradeAnswers } from "../src/lib/scoring";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const ID = "demo-";
const mine = { id: { startsWith: ID } };
const NO_PASSWORD = "!"; // verifyPassword() refuses anything that is not a known hash format
const LOGIN_PHONE = "998001234567";

let seed = 20261220;
function rnd() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
const ago = (days: number) => new Date(Date.now() - days * DAY_MS);
const same = (s: string) => ({ uz: s, en: s, ru: s });

async function remove() {
  // Attempts, activity, practice, payments and group places of sample students go with them (cascade).
  await db.application.deleteMany({ where: mine });
  await db.session.deleteMany({ where: { userId: { startsWith: ID } } });
  await db.student.deleteMany({ where: mine });
  await db.group.deleteMany({ where: mine });
  await db.admin.deleteMany({ where: mine });
  await db.course.deleteMany({ where: mine });
  await db.teacher.deleteMany({ where: mine });
  await db.showcaseResult.deleteMany({ where: mine });
}

const NAMES = [
  "Madina Tosheva", "Bekzod Sobirov", "Nilufar Ahmedova", "Javlon Rustamov", "Zarina Komilova", "Otabek Nurmatov", "Shahlo Mirzayeva", "Azizbek Qodirov",
  "Sevinch Olimova", "Diyorbek Yusupov", "Mohira Salimova", "Sherzod Haydarov", "Gulnoza Ismoilova", "Islom Turgunov", "Kamila Abdurahmonova", "Temur Saidov",
  "Laylo Hamidova", "Jahongir Ergashev", "Dilfuza Norova", "Ulug‘bek Raximov", "Ruxshona Jalilova", "Abdulloh Karimov", "Sabina Umarova", "Farrux Tojiyev",
  "Malika Xolmatova", "Sardor Nazarov", "Oysha Bekmurodova", "Amir Shodiyev", "Nozima Sultonova", "Doston Aliyev", "Iroda Yo‘ldosheva", "Behruz Hakimov",
  "Feruza G‘aniyeva", "Asilbek Murodov", "Kamola Tursunova", "Rustam Bozorov", "Durdona Xasanova", "Ibrohim Zokirov", "Shirin Valiyeva",
];
const SCHOOLS = ["Maktab № 110", "Maktab № 21", "Maktab № 64", "Prezident maktabi", "Al-Xorazmiy maktabi", "Litsey № 2", "Ixtisoslashgan maktab", ""];
const NOTES = ["", "", "", "Math kuchli, R&W ustida ishlash kerak.", "Ikki guruhda: Math va R&W.", "Har hafta mock test topshiradi.", "Lug‘at ustida ko‘proq ishlash kerak."];

async function fill() {
  const base = await db.course.findMany({ where: { NOT: mine }, orderBy: { sortOrder: "asc" } });
  const tests = await db.test.findMany({ where: { slug: { in: ["placement", "mock"] } } });
  const placement = tests.find((t) => t.slug === "placement");
  const mock = tests.find((t) => t.slug === "mock");
  if (!base.length || !placement || !mock) throw new Error("Run `npm run db:seed` first: the courses and tests are missing.");
  // A working centre keeps real accounts in here; sample people do not belong next to them.
  if (await db.payment.count({ where: { status: "PAID", student: { NOT: mine } } })) throw new Error("This database has real payments. Sample data is only for a demonstration site.");

  await remove();

  await db.course.createMany({
    data: [
      { id: ID + "c1", sortOrder: 4, name: same("SAT Reading & Writing"), target: "R&W 700+", months: 2, days: [2, 4, 6], time: "15:00", price: 1100000, seats: 7,
        desc: { uz: "Faqat R&W bo‘limi: matn tahlili, grammatika qoidalari va akademik lug‘at.", en: "The R&W section only: text analysis, grammar rules and academic vocabulary.", ru: "Только раздел R&W: анализ текста, правила грамматики и академическая лексика." } },
      { id: ID + "c2", sortOrder: 5, name: same("SAT Intensive"), target: "1500+", months: 2, days: [1, 2, 3, 4, 5], time: "09:00", price: 2200000, seats: 4,
        desc: { uz: "Imtihonga 2 oy qolganlar uchun: har kuni dars va haftasiga ikkita mock test.", en: "For students two months from the exam: daily lessons and two mock tests a week.", ru: "Для тех, у кого до экзамена два месяца: занятия каждый день и два mock‑теста в неделю." } },
      { id: ID + "c3", sortOrder: 6, name: same("SAT Weekend"), target: "1300+", months: 5, days: [6, 0], time: "10:00", price: 950000, seats: 9,
        desc: { uz: "Dam olish kunlari dars: maktab bilan birga bosqichma-bosqich tayyorgarlik.", en: "Weekend lessons: steady preparation alongside school.", ru: "Занятия в выходные: постепенная подготовка параллельно со школой." } },
    ],
  });
  await db.teacher.createMany({
    data: [
      { id: ID + "t1", name: "Aziza Nurmatova", role: "rw", subjects: ["rw", "english"], years: 8, satScore: 1550, hue: 280, sortOrder: 5, students: 340 },
      { id: ID + "t2", name: "Timur Aliyev", role: "math", subjects: ["math"], years: 3, satScore: 1530, hue: 20, sortOrder: 6, students: 120 },
    ],
  });
  await db.showcaseResult.createMany({
    data: ([["J. Ergashev", 750, 790, 2026], ["Z. Komilova", 760, 760, 2026], ["A. Qodirov", 710, 780, 2026], ["S. Olimova", 740, 720, 2026], ["T. Saidov", 690, 750, 2026], ["K. Tursunova", 700, 710, 2026]] as const)
      .map(([name, rw, math, year], i) => ({ id: `${ID}r${i}`, name, rw, math, total: rw + math, year })),
  });

  const staff = [["Dilnoza Karimova", "TEACHER"], ["Jasur Rahimov", "TEACHER"], ["Malika Yusupova", "TEACHER"], ["Sardor Ismoilov", "TEACHER"], ["Nargiza Saidova", "MANAGER"]] as const;
  await db.admin.createMany({
    data: staff.map(([name, role], i) => ({ id: `${ID}a${i}`, name, role, email: `demo-staff-${i + 1}@example.com`, passwordHash: NO_PASSWORD, createdAt: ago(300 - i * 20), lastLoginAt: ago(rnd() * 2) })),
  });

  const courses = [...base.map((c) => ({ id: c.id, price: c.price })), { id: ID + "c1", price: 1100000 }, { id: ID + "c2", price: 2200000 }, { id: ID + "c3", price: 950000 }];
  const at = (i: number) => courses[i % courses.length];
  const groups = ([
    ["PRE-A1", 0, 0, [1, 3, 5], "15:00", "16:30"], ["SAT-A1", 1, 1, [2, 4, 6], "17:00", "19:00"], ["SAT-A2", 1, 2, [1, 3, 5], "17:00", "19:00"], ["MATH-M1", 2, 3, [1, 3, 5], "18:30", "20:00"],
    ["MATH-M2", 2, 0, [2, 4, 6], "18:30", "20:00"], ["RW-B1", 3, 1, [2, 4, 6], "15:00", "16:30"], ["INT-1", 4, 2, [1, 2, 3, 4, 5], "09:00", "11:00"], ["WKND-1", 5, 3, [6, 0], "10:00", "12:30"],
  ] as [string, number, number, number[], string, string][]).map(([name, c, t, days, time, endTime], i) => ({ id: `${ID}g${i}`, name, courseId: at(c).id, price: at(c).price, teacherId: `${ID}a${t}`, days, time, endTime }));
  await db.group.createMany({ data: groups.map(({ price: _p, ...g }) => ({ ...g, createdAt: ago(200) })) });

  const loginPassword = randomBytes(9).toString("base64url");
  const people = ["Demo O‘quvchi", ...NAMES].map((name, i) => {
    const joined = i === 0 ? 190 : int(15, 210);
    // Most are active, some have slowed down, a few have stopped: the activity page shows every status.
    const last = i === 0 ? 0 : i % 11 === 0 ? int(16, 40) : i % 6 === 0 ? int(5, 11) : int(0, 2);
    return {
      id: `${ID}s${i}`, name, joined, last: Math.min(last, joined - 1), skill: i === 0 ? 0.7 : 0.52 + rnd() * 0.34, pace: i === 0 ? 0.75 : 0.25 + rnd() * 0.55, group: groups[i % groups.length],
      phone: i === 0 ? LOGIN_PHONE : `99800${String(2000000 + i * 13577).slice(0, 7)}`,
    };
  });
  const loginHash = await hashPassword(loginPassword);
  await db.student.createMany({
    data: people.map((p, i) => ({
      id: p.id, name: p.name, phone: p.phone, passwordHash: i === 0 ? loginHash : NO_PASSWORD, targetScore: pick([1200, 1300, 1350, 1400, 1450, 1500]), createdAt: ago(p.joined), lastLoginAt: ago(p.last),
      parentPhone: i % 4 === 3 ? "" : `99800${String(7000000 + i * 11939).slice(0, 7)}`, school: pick(SCHOOLS), grade: pick(["g9", "g10", "g11", "g11", "g_grad"]), placementScore: int(88, 125) * 10, notes: i ? pick(NOTES) : "",
    })),
  });
  await db.studentGroup.createMany({
    data: people.flatMap((p, i) => [{ studentId: p.id, groupId: p.group.id }, ...(i % 9 === 1 ? [{ studentId: p.id, groupId: groups[(i + 4) % groups.length].id }] : [])]),
  });

  // Test results: real questions and real answers, so the review page of every attempt works.
  const bank = await db.question.findMany({ where: { active: true, draft: false }, orderBy: { createdAt: "asc" }, select: { id: true, section: true, type: true, answer: true, options: true } });
  const ordered = [...bank.filter((q) => q.section === "RW"), ...bank.filter((q) => q.section === "MATH")];
  const placed = (await db.testQuestion.findMany({ where: { testId: placement.id }, orderBy: { position: "asc" } })).map((x) => x.questionId);
  const placementQs = ordered.filter((q) => placed.includes(q.id));
  type Day = { questions: number; correct: number; rwCount: number; rwCorrect: number; mathCount: number; mathCorrect: number; seconds: number };
  const days = new Map<string, Day>();
  const add = (student: string, key: string, d: Day) => {
    const k = `${student}|${key}`;
    const o = days.get(k);
    days.set(k, o ? (Object.fromEntries(Object.entries(o).map(([f, v]) => [f, v + d[f as keyof Day]])) as Day) : d);
  };
  const answerOf = (q: (typeof bank)[number], right: boolean) => (right ? q.answer : q.type === "MCQ" ? String((Number(q.answer) + int(1, 3)) % q.options.length) : String(int(1, 9)));
  const attempts = people.flatMap((p, pi) => {
    const mocks = pi === 0 ? 7 : Math.min(6, Math.floor((p.joined - p.last) / 22));
    return Array.from({ length: mocks + 1 }, (_, n) => {
      const test = n ? mock : placement;
      const qs = n ? ordered : placementQs;
      const back = n ? p.last + ((p.joined - p.last - 3) * (mocks - n)) / Math.max(1, mocks) : p.joined - 1;
      const level = Math.min(0.9, p.skill - 0.12 + (0.28 * n) / Math.max(1, mocks));
      const answers = Object.fromEntries(qs.map((q) => [q.id, answerOf(q, rnd() < level)]));
      const score = gradeAnswers(qs, answers);
      const timeSec = Math.round(test.minutes * 60 * (0.65 + rnd() * 0.33));
      const end = new Date(ago(Math.max(0, back)).getTime() - int(1, 5) * 600e3);
      add(p.id, dayKey(end), { questions: qs.length, correct: score.rwCorrect + score.mathCorrect, rwCount: score.rwCount, rwCorrect: score.rwCorrect, mathCount: score.mathCount, mathCorrect: score.mathCorrect, seconds: timeSec });
      return {
        id: `${ID}t${pi}-${n}`, studentId: p.id, testId: test.id, status: "SUBMITTED" as const, startedAt: new Date(end.getTime() - timeSec * 1000), endsAt: new Date(end.getTime() - timeSec * 1000 + test.minutes * 60e3),
        submittedAt: end, timeSec, questionIds: qs.map((q) => q.id), answers, ...score,
      };
    });
  });
  await db.attempt.createMany({ data: attempts });

  const today = dayKey();
  for (const p of people) {
    for (let back = p.joined - 1; back >= p.last; back--) {
      const key = addDays(today, -back);
      if (back > p.last + 3 && rnd() > p.pace * (weekday(key) === 0 ? 0.5 : 1)) continue;
      const n = int(5, 34);
      const acc = Math.min(0.96, p.skill + 0.18 * (1 - back / p.joined) + (rnd() - 0.5) * 0.12);
      const rwCount = Math.floor(n / 2);
      const rwCorrect = Math.round(rwCount * acc);
      const mathCorrect = Math.round((n - rwCount) * acc);
      add(p.id, key, { questions: n, correct: rwCorrect + mathCorrect, rwCount, rwCorrect, mathCount: n - rwCount, mathCorrect, seconds: n * int(45, 95) });
    }
  }
  await db.activityDay.createMany({ data: [...days].map(([k, d]) => ({ studentId: k.split("|")[0], day: keyToDate(k.split("|")[1]), ...d })) });
  await db.practiceAnswer.createMany({
    data: people.flatMap((p, pi) => Array.from({ length: 14 }, (_, n) => {
      const q = ordered[(n + pi) % ordered.length];
      const right = rnd() < p.skill;
      return { id: `${ID}p${pi}-${n}`, studentId: p.id, questionId: q.id, answer: answerOf(q, right), correct: right, seconds: int(25, 110), createdAt: ago(p.last + n / 3) };
    })),
  });

  // Monthly payments, the latest one this month; a few wait for staff or were turned down.
  const payments = people.flatMap((p, pi) => {
    const months = Math.min(4, Math.ceil(p.joined / 30));
    return Array.from({ length: months }, (_, n) => {
      const latest = n === months - 1;
      const status = latest && pi % 13 === 5 ? ("PENDING" as const) : latest && pi % 13 === 8 ? ("REJECTED" as const) : ("PAID" as const);
      const when = ago((months - 1 - n) * 30 + rnd() * Math.min(12, p.joined));
      return {
        id: `${ID}m${pi}-${n}`, studentId: p.id, courseId: p.group.courseId, months: 1, amount: p.group.price, method: status === "PENDING" ? ("CLICK" as const) : status === "REJECTED" ? ("CARD" as const) : pick(["CARD", "CARD", "CLICK", "PAYME", "CASH"] as const),
        status, createdAt: when, updatedAt: when, paidAt: status === "PAID" ? when : null, adminNote: status === "REJECTED" ? "Chekdagi summa kurs narxiga mos emas." : "",
      };
    });
  }).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  await db.payment.createMany({ data: payments });

  const leads = ["Aziza Rahmonova", "Timur Hasanov", "Sevara Qodirova", "Rustam Yuldashev", "Kamola Yoqubova", "Jasmina Ortiqova", "Sanjar Mahmudov", "Lola Fayziyeva", "Bobur Eshonqulov", "Nigora Sattorova", "Umid Rajabov", "Zuhra Alimova", "Akmal Jo‘rayev", "Parizoda Nematova", "Shaxzod Ibragimov", "Munisa Qosimova"];
  const { appCounter } = await db.settings.update({ where: { id: 1 }, data: { appCounter: { increment: leads.length } } });
  await db.application.createMany({
    data: leads.map((name, i) => ({
      id: `${ID}l${i}`, ref: "A-" + (appCounter - i), name, phone: `99800${String(5000000 + i * 17393).slice(0, 7)}`, grade: pick(["g9", "g10", "g11", "g_grad"]), time: pick(["time_m", "time_a", "time_e"]), courseId: i % 7 === 6 ? null : at(i).id,
      status: i < 5 ? ("NEW" as const) : i < 9 ? ("CONTACTED" as const) : i < 14 ? ("ENROLLED" as const) : ("DECLINED" as const), source: pick(["WEBSITE", "WEBSITE", "INSTAGRAM", "TELEGRAM", "PHONE", "WALK_IN"] as const), createdAt: ago(i * 1.3 + rnd()),
    })),
  });

  console.log(`Sample data added: ${people.length} students, ${groups.length} groups, ${attempts.length} test results, ${payments.length} payments, ${leads.length} applications.`);
  console.log(`\nSample student sign-in (shown once):\n  Phone:    +998 00 123 45 67\n  Password: ${loginPassword}\n`);
}

const removing = process.argv.includes("--remove");
(removing ? remove().then(() => console.log("Sample data removed.")) : fill())
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => db.$disconnect());

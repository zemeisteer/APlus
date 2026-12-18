/**
 * Seeds site content from the claude.ai demo: settings, courses, teachers, showcase results, the question bank and tests.
 * Runs only on an empty database. With SEED_DEMO=1 it also adds sample students, activity, attempts and applications.
 */
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "../src/lib/password";
import { scoreOf } from "../src/lib/scoring";
import { addDays, dayKey, keyToDate, DAY_MS } from "../src/lib/dates";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

type Q = [string, "RW" | "MATH", "MCQ" | "NUM", string, string, string[], string, string, string, string];
const BANK: Q[] = [
  ["rw1", "RW", "MCQ", "", "The researcher’s conclusions were ______ by the data: every new experiment confirmed her original hypothesis.", ["undermined", "corroborated", "obscured", "postponed"], "1",
    "“Corroborated” — tasdiqlangan degani. Har bir yangi tajriba gipotezani tasdiqlagan.", "“Corroborated” means confirmed. Every new experiment confirmed her hypothesis, so the data supported it.", "«Corroborated» — подтверждённый. Каждый новый эксперимент подтвердил гипотезу."],
  ["rw2", "RW", "MCQ", "", "The committee, along with several outside advisers, ______ expected to release its final report next month.", ["are", "were", "is", "have been"], "2",
    "Ega — “committee” (birlik). “Along with…” eganing sonini o‘zgartirmaydi, shuning uchun “is”.", "The subject is “committee” (singular). “Along with…” does not change the number, so “is”.", "Подлежащее — «committee» (ед. число). «Along with…» число не меняет, поэтому «is»."],
  ["rw3", "RW", "MCQ", "", "The museum’s new exhibit features three artists ______ a sculptor, a photographer, and a painter.", [",", ";", ":", "(no punctuation)"], "2",
    "To‘liq gapdan keyin ro‘yxat boshlanganda ikki nuqta qo‘yiladi.", "A colon follows a complete sentence to introduce a list.", "После законченного предложения перед списком ставится двоеточие."],
  ["rw4", "RW", "MCQ", "Solar panels have become far cheaper over the past decade. ______ many homeowners still hesitate to install them because of the upfront cost.", "Which choice completes the text with the most logical transition?", ["Therefore,", "Similarly,", "However,", "For example,"], "2",
    "Ikkinchi gap birinchisiga zid: arzonlashdi, lekin hali ham ikkilanishadi. Shuning uchun “However”.", "The second sentence contrasts with the first: cheaper, yet people hesitate. So “However”.", "Второе предложение противопоставлено первому: подешевели, но люди сомневаются. Значит «However»."],
  ["rw5", "RW", "MCQ", "Bumblebees can learn to pull a string to reach a reward, a task they would never meet in nature. In one experiment, bees that watched a trained bee solve the puzzle mastered it faster than bees that learned alone. The result suggests that bees can pass new behaviors to one another.", "Which choice best states the main idea of the text?", ["Bumblebees prefer to learn alone.", "Bumblebees can learn a new skill by watching other bees.", "Pulling strings is a common behavior in the wild.", "Trained bees are faster than untrained bees at every task."], "1",
    "Matn bitta fikrga olib keladi: arilar boshqalarni kuzatib yangi ko‘nikma o‘rganadi.", "The text builds to one idea: bees can learn a new skill by watching others.", "Текст подводит к одной мысли: пчёлы могут осваивать новый навык, наблюдая за другими."],
  ["rw6", "RW", "MCQ", "City planners expected a new bike lane to reduce downtown car traffic. A year after it opened, car traffic had not changed, but the number of shoppers at nearby stores had risen.", "Based on the text, which statement is accurate?", ["The bike lane reduced car traffic downtown.", "Car traffic stayed about the same after the bike lane opened.", "Stores near the bike lane lost customers.", "Planners did not expect any change."], "1",
    "Matnda mashinalar oqimi o‘zgarmagani aytilgan.", "The text says car traffic had not changed.", "В тексте сказано, что поток машин не изменился."],
  ["rw7", "RW", "MCQ", "", "Although the author’s early novels were largely ignored by critics, her final book received ______ praise, winning three major awards.", ["grudging", "widespread", "indifferent", "minimal"], "1",
    "Uchta yirik mukofot keng e’tirofni bildiradi. “Although” esa avvalgi e’tiborsizlikka zid keladi.", "Three major awards signal broad praise, which contrasts with the early neglect that “Although” sets up.", "Три крупные награды означают широкое признание. Это контрастирует с прежним невниманием."],
  ["m1", "MATH", "MCQ", "", "If 3x + 7 = 25, what is the value of 6x?", ["6", "12", "18", "36"], "3",
    "3x = 18, demak 6x = 36. Qisqa yo‘l: 6x bu 2 × 3x.", "3x = 18, so 6x = 36. Shortcut: 6x is just 2 × 3x.", "3x = 18, значит 6x = 36. Быстрее: 6x — это 2 × 3x."],
  ["m2", "MATH", "MCQ", "", "A gym charges a one-time fee of $40 plus $25 per month. Which equation gives the total cost C after m months?", ["C = 40m + 25", "C = 25m + 40", "C = 65m", "C = 40 − 25m"], "1",
    "Bir martalik to‘lov (40) o‘zgarmas, oylik to‘lov (25) m ga ko‘payadi: C = 25m + 40.", "The one-time fee (40) is the constant; the monthly fee (25) multiplies m: C = 25m + 40.", "Разовый взнос (40) — константа, ежемесячный (25) умножается на m: C = 25m + 40."],
  ["m3", "MATH", "NUM", "", "A jacket originally priced at $80 is on sale for 25% off. What is the sale price, in dollars?", [], "60",
    "25% chegirma narxning 75% ini qoldiradi: 80 × 0,75 = 60.", "25% off leaves 75% of the price: 80 × 0.75 = 60.", "Скидка 25% оставляет 75% цены: 80 × 0,75 = 60."],
  ["m4", "MATH", "MCQ", "", "What are the solutions of x² − 5x + 6 = 0?", ["x = −2 and x = −3", "x = 2 and x = 3", "x = 1 and x = 6", "x = −1 and x = −6"], "1",
    "(x − 2)(x − 3) = 0, demak x = 2 yoki x = 3.", "(x − 2)(x − 3) = 0, so x = 2 or x = 3.", "(x − 2)(x − 3) = 0, значит x = 2 или x = 3."],
  ["m5", "MATH", "MCQ", "", "If x + y = 10 and x − y = 4, what is the value of x?", ["3", "6", "7", "14"], "2",
    "Tenglamalarni qo‘shing: 2x = 14, x = 7.", "Add the equations: 2x = 14, so x = 7.", "Сложите уравнения: 2x = 14, x = 7."],
  ["m6", "MATH", "MCQ", "", "The mean of five numbers is 12. Four of the numbers are 8, 10, 14, and 16. What is the fifth number?", ["10", "12", "14", "16"], "1",
    "Yig‘indi 5 × 12 = 60. Ma’lum to‘rttasi 48 beradi, beshinchisi 12.", "The total is 5 × 12 = 60. The four known numbers add to 48, so the fifth is 12.", "Сумма 5 × 12 = 60. Четыре известных числа дают 48, значит пятое — 12."],
  ["m7", "MATH", "NUM", "", "A right triangle has legs of length 6 and 8. What is the length of its hypotenuse?", [], "10",
    "Pifagor: 6² + 8² = 100, gipotenuza 10.", "Pythagoras: 6² + 8² = 100, so the hypotenuse is 10.", "Теорема Пифагора: 6² + 8² = 100, гипотенуза 10."],
];

const TOPICS: Record<string, string> = {
  rw1: "Words in context", rw2: "Subject-verb agreement", rw3: "Punctuation", rw4: "Transitions", rw5: "Central idea", rw6: "Inference", rw7: "Words in context",
  m1: "Linear equations", m2: "Linear functions", m3: "Percentages", m4: "Quadratics", m5: "Systems of equations", m6: "Statistics", m7: "Geometry",
};

async function seedContent() {
  if (await db.settings.findUnique({ where: { id: 1 } })) {
    console.log("Content already seeded, skipping.");
    return;
  }
  await db.settings.create({
    data: {
      id: 1,
      name: "A+ Academy",
      phone: "+998 XX XXX XX XX",
      hours: "09:00 – 18:00",
      address: { uz: "Shahar markazi, namuna manzil", en: "City centre, sample address", ru: "Центр города, пример адреса" },
      announce: { uz: "Yangi guruhlarga qabul ochiq. Placement testga yoziling.", en: "Enrolment is open for new groups. Book your placement test.", ru: "Открыт набор в новые группы. Запишитесь на placement‑тест." },
      showAnnounce: true,
    },
  });
  const course = (sortOrder: number, n: string, d: Record<string, string>, target: string, months: number, days: number[], time: string, price: number, seats: number) =>
    db.course.create({ data: { sortOrder, name: { uz: n, en: n, ru: n }, desc: d, target, months, days, time, price, seats } });
  await course(1, "Pre-SAT", { uz: "Asosiy ingliz tili va matematikadagi bo‘shliqlarni yopadi. To‘liq SAT kursidan oldingi poydevor.", en: "Closes gaps in core English and math. The foundation before the full SAT course.", ru: "Закрывает пробелы в базовом английском и математике. Фундамент перед полным курсом SAT." }, "1100+", 3, [1, 3, 5], "15:00", 900000, 6);
  await course(2, "SAT Advanced", { uz: "To‘liq SAT dasturi: Reading & Writing va Math, har hafta mock test.", en: "The full SAT program: Reading & Writing and Math, with a mock test every week.", ru: "Полная программа SAT: Reading & Writing и Math, каждую неделю mock‑тест." }, "1400+", 4, [2, 4, 6], "17:00", 1400000, 3);
  await course(3, "SAT Math", { uz: "Faqat matematika bo‘limi: tezlik, tuzoqli savollar va grid-in masalalar.", en: "The math section only: speed, trap questions and grid-in problems.", ru: "Только раздел Math: скорость, ловушки и задачи с числовым ответом." }, "Math 750+", 2, [1, 3, 5], "18:30", 1100000, 5);
  await db.teacher.createMany({
    data: [
      { name: "Dilnoza Karimova", role: "math", years: 7, satScore: 1560, hue: 48, sortOrder: 1, students: 320 },
      { name: "Jasur Rahimov", role: "rw", years: 5, satScore: 1540, hue: 200, sortOrder: 2, students: 210 },
      { name: "Malika Yusupova", role: "rw", years: 6, satScore: 1520, hue: 330, sortOrder: 3, students: 260 },
      { name: "Sardor Ismoilov", role: "math", years: 4, satScore: 1500, hue: 140, sortOrder: 4, students: 150 },
    ],
  });
  await db.showcaseResult.createMany({
    data: [
      ["A. Karimova", 780, 780, 2025], ["B. Saidov", 770, 770, 2025], ["N. Abdullaeva", 740, 770, 2025], ["S. Yuldashev", 720, 760, 2025],
      ["M. Tursunova", 700, 730, 2025], ["D. Nazarov", 690, 700, 2024], ["L. Ergasheva", 640, 670, 2024], ["O. Rustamov", 620, 630, 2024],
    ].map(([name, rw, math, year]) => ({ name: name as string, rw: rw as number, math: math as number, total: (rw as number) + (math as number), year: year as number })),
  });
  const ids: Record<string, string> = {};
  for (let i = 0; i < BANK.length; i++) {
    const [key, section, type, passage, stem, options, answer, uz, en, ru] = BANK[i];
    const q = await db.question.create({
      data: {
        section, type, passage, stem, options, answer, explanation: { uz, en, ru }, topic: TOPICS[key] ?? "General",
        difficulty: (["EASY", "MEDIUM", "HARD"] as const)[i % 3],
        createdAt: new Date(Date.now() - (BANK.length - i) * 1000) },
    });
    ids[key] = q.id;
  }
  // Two AI-made drafts waiting for review (drafts never reach tests or practice).
  await db.question.createMany({
    data: [
      {
        section: "MATH", type: "MCQ", passage: "", stem: "If \\(3x - 7 = 11\\), what is the value of \\(x\\)?", options: ["4", "6", "18", "\\(\\frac{4}{3}\\)"], answer: "1",
        explanation: { en: "Add 7 to both sides: 3x = 18, so x = 6.", uz: "", ru: "" }, topic: "Linear equations", difficulty: "EASY", draft: true, origin: "ai",
      },
      {
        section: "RW", type: "MCQ", passage: "The museum's new wing, designed to let in natural light, ______ visitors to see the paintings as the artists did.",
        stem: "Which choice completes the text so that it conforms to the conventions of Standard English?", options: ["allow", "allows", "allowing", "have allowed"], answer: "1",
        explanation: { en: "The subject is the singular noun “wing”, so the verb must be “allows”.", uz: "", ru: "" }, topic: "Subject-verb agreement", difficulty: "MEDIUM", draft: true, origin: "pdf",
      },
    ],
  });
  const placement = await db.test.create({
    data: { slug: "placement", kind: "PLACEMENT", sortOrder: 1, minutes: 12, title: { uz: "Placement test", en: "Placement test", ru: "Placement‑тест" } },
  });
  await db.testQuestion.createMany({
    data: ["rw1", "rw2", "rw3", "rw4", "m1", "m2", "m3", "m4"].map((k, i) => ({ testId: placement.id, questionId: ids[k], position: i })),
  });
  await db.test.create({
    data: { slug: "mock", kind: "MOCK", sortOrder: 2, minutes: 25, useAllQuestions: true, title: { uz: "SAT mini mock", en: "SAT mini mock", ru: "SAT mini mock" } },
  });
  await db.test.create({
    data: {
      slug: "full-sat", kind: "MOCK", sortOrder: 3, minutes: 134, useAllQuestions: true, modular: true,
      title: { uz: "To‘liq SAT (4 modul)", en: "Full SAT (4 modules)", ru: "Полный SAT (4 модуля)" },
    },
  });
  console.log("Seeded site content.");
}

/* ---------- optional demo data ---------- */

function rng(s: number) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Extra = { parentPhone: string; school: string; grade: string; placementScore: number | null; notes: string };
const ex = (parentPhone: string, school: string, grade: string, placementScore: number | null, notes = ""): Extra => ({ parentPhone, school, grade, placementScore, notes });
const PROF: { name: string; phone: string; join: number; last: number; p: number; k: number; force: number; target: number; extra: Extra }[] = [
  { name: "Demo Student", phone: "998901234567", join: 200, last: 0, p: 0.6, k: 1, force: 5, target: 1400, extra: ex("998901230000", "Maktab № 110", "g11", 1080, "Math kuchli, R&W ustida ishlash kerak.") },
  { name: "Madina T.", phone: "998911112233", join: 150, last: 2, p: 0.3, k: 0.8, force: 0, target: 1300, extra: ex("998911110000", "Prezident maktabi", "g10", 1150) },
  { name: "Bekzod S.", phone: "998933334455", join: 120, last: 12, p: 0.25, k: 0.7, force: 0, target: 1200, extra: ex("", "Maktab № 21", "g11", 980, "Ota-onasi bilan bog‘lanish kerak.") },
  { name: "Nilufar A.", phone: "998944445566", join: 170, last: 0, p: 0.85, k: 1.2, force: 9, target: 1500, extra: ex("998944440000", "Al-Xorazmiy maktabi", "g11", 1290) },
  { name: "Javlon R.", phone: "998955556677", join: 140, last: 6, p: 0.45, k: 0.9, force: 0, target: 1400, extra: ex("998955550000", "Litsey № 2", "g10", 1100) },
  { name: "Zarina K.", phone: "998966667788", join: 24, last: 1, p: 0.65, k: 0.9, force: 3, target: 1300, extra: ex("", "Maktab № 64", "g9", null) },
  { name: "Otabek N.", phone: "998977778899", join: 190, last: 38, p: 0.5, k: 0.8, force: 0, target: 1200, extra: ex("998977770000", "", "g_grad", 1010) },
  { name: "Shahlo M.", phone: "998988889900", join: 90, last: 0, p: 0.55, k: 1, force: 2, target: 1450, extra: ex("998988880000", "Maktab № 1", "g11", 1200, "Ikki guruhda: Math va R&W.") },
];
const ATT: [number, "placement" | "mock", number, number, number, number, number, number][] = [
  [0, "placement", 28, 540, 2, 4, 1, 4], [0, "mock", 14, 1320, 4, 7, 3, 7], [0, "mock", 4, 1280, 5, 7, 5, 7],
  [1, "placement", 17, 610, 3, 4, 2, 4], [1, "mock", 6, 1400, 5, 7, 4, 7],
  [2, "placement", 50, 500, 1, 4, 2, 4], [2, "mock", 29, 1450, 3, 7, 3, 7],
  [3, "placement", 100, 480, 3, 4, 3, 4], [3, "mock", 60, 1300, 5, 7, 5, 7], [3, "mock", 30, 1250, 6, 7, 5, 7], [3, "mock", 9, 1210, 6, 7, 7, 7],
  [4, "placement", 90, 530, 2, 4, 2, 4], [4, "mock", 40, 1420, 4, 7, 4, 7], [4, "mock", 12, 1390, 4, 7, 5, 7],
  [5, "placement", 22, 560, 2, 4, 1, 4], [5, "mock", 8, 1360, 3, 7, 3, 7],
  [6, "placement", 150, 520, 2, 4, 2, 4], [6, "mock", 95, 1440, 3, 7, 3, 7], [6, "mock", 60, 1410, 3, 7, 4, 7],
  [7, "placement", 60, 495, 3, 4, 2, 4], [7, "mock", 25, 1330, 4, 7, 5, 7], [7, "mock", 3, 1270, 5, 7, 6, 7],
];

async function seedDemo() {
  if ((await db.student.count()) > 0) {
    console.log("Students exist, skipping demo data.");
    return;
  }
  const today = dayKey();
  const hash = await hashPassword("demo1234");
  const tests = Object.fromEntries((await db.test.findMany()).map((t) => [t.slug, t]));
  // A demo teacher (password demo-teacher-1) with one of the two demo groups.
  const teacher = await db.admin.upsert({
    where: { email: "teacher@example.com" },
    create: { email: "teacher@example.com", name: "Demo Teacher", role: "TEACHER", passwordHash: await hashPassword("demo-teacher-1") },
    update: {},
  });
  const courseList = await db.course.findMany({ orderBy: { sortOrder: "asc" } });
  const groups = [
    await db.group.create({ data: { name: "SAT-A1", schedule: "Du/Chor/Ju 17:00", days: [1, 3, 5], time: "17:00", endTime: "18:30", courseId: courseList[1]?.id, teacherId: teacher.id } }),
    await db.group.create({ data: { name: "PRE-B2", schedule: "Se/Pay/Sha 15:00", days: [2, 4, 6], time: "15:00", endTime: "16:30", courseId: courseList[0]?.id } }),
    await db.group.create({ data: { name: "MATH-M1", days: [1, 3, 5], time: "18:30", endTime: "20:00", courseId: courseList[2]?.id } }),
  ];
  // A demo manager (password demo-manager-1): applications, students, payments and groups only.
  await db.admin.upsert({
    where: { email: "manager@example.com" },
    create: { email: "manager@example.com", name: "Demo Manager", role: "MANAGER", passwordHash: await hashPassword("demo-manager-1") },
    update: {},
  });
  for (let i = 0; i < PROF.length; i++) {
    const p = PROF[i];
    const s = await db.student.create({
      data: {
        name: p.name, phone: p.phone, passwordHash: hash, targetScore: p.target, createdAt: new Date(Date.now() - p.join * DAY_MS),
        ...p.extra,
        // The last demo student takes two groups (SAT Math and R&W) to show several groups per student.
        groups: { create: i < 4 ? [{ groupId: groups[0].id }] : i < 7 ? [{ groupId: groups[1].id }] : [{ groupId: groups[2].id }, { groupId: groups[1].id }] },
      },
    });
    const r = rng(4242 + i * 97);
    const days: { studentId: string; day: Date; questions: number; correct: number; rwCount: number; rwCorrect: number; mathCount: number; mathCorrect: number; seconds: number }[] = [];
    for (let ago = p.join; ago >= p.last; ago--) {
      const key = addDays(today, -ago);
      const dow = new Date(key + "T00:00:00Z").getUTCDay();
      const pr = p.p * (dow === 0 ? 0.5 : dow === 6 ? 0.7 : 1) * (0.75 + 0.5 * (1 - ago / p.join));
      if (ago < p.force || ago === p.last || r() < Math.min(0.97, pr)) {
        const prog = 1 - ago / p.join;
        const q = Math.max(3, Math.round((6 + r() * 30) * p.k * (0.7 + 0.5 * prog)));
        const acc = Math.min(0.95, 0.48 + 0.25 * prog + r() * 0.12);
        const c = Math.round(q * acc);
        const rwN = Math.floor(q / 2), rwC = Math.min(rwN, Math.round(c * 0.47));
        days.push({ studentId: s.id, day: keyToDate(key), questions: q, correct: c, rwCount: rwN, rwCorrect: rwC, mathCount: q - rwN, mathCorrect: c - rwC, seconds: Math.round(q * (50 + r() * 45)) });
      }
    }
    await db.activityDay.createMany({ data: days });
    for (const [si, slug, ago, sec, rwC, rwN, mC, mN] of ATT.filter((a) => a[0] === i)) {
      void si;
      const sc = scoreOf(rwC, rwN, mC, mN);
      const at = new Date(Date.now() - ago * DAY_MS);
      await db.attempt.create({
        data: {
          studentId: s.id, testId: tests[slug].id, status: "SUBMITTED", startedAt: new Date(at.getTime() - sec * 1000), endsAt: at, submittedAt: at,
          timeSec: sec, questionIds: [], ...sc,
        },
      });
      const k = keyToDate(dayKey(at));
      await db.activityDay.upsert({
        where: { studentId_day: { studentId: s.id, day: k } },
        create: { studentId: s.id, day: k, questions: sc.rwCount + sc.mathCount, correct: sc.rwCorrect + sc.mathCorrect, rwCount: rwN, rwCorrect: rwC, mathCount: mN, mathCorrect: mC, seconds: sec },
        update: { questions: { increment: rwN + mN }, correct: { increment: rwC + mC }, rwCount: { increment: rwN }, rwCorrect: { increment: rwC }, mathCount: { increment: mN }, mathCorrect: { increment: mC }, seconds: { increment: sec } },
      });
    }
  }
  const courses = await db.course.findMany({ orderBy: { sortOrder: "asc" } });
  const apps: [string, string, string, number, string, string, number, string][] = [
    ["Aziza Rahmonova", "998901112233", "g11", 1, "time_e", "NEW", 0.3, "WEBSITE"],
    ["Timur Aliyev", "998935556677", "g10", 0, "time_a", "NEW", 1.2, "INSTAGRAM"],
    ["Sevara Qodirova", "998977770099", "g_grad", 2, "time_m", "CONTACTED", 2.5, "PHONE"],
    ["Rustam Hasanov", "998909990011", "g11", 1, "time_e", "ENROLLED", 4, "WALK_IN"],
    ["Kamola Yoqubova", "998946665544", "g9", -1, "time_a", "DECLINED", 6, "TELEGRAM"],
  ];
  let n = (await db.settings.findUnique({ where: { id: 1 } }))!.appCounter;
  for (const [name, phone, grade, ci, time, status, ago, source] of apps) {
    n++;
    await db.application.create({
      data: { ref: "A-" + n, name, phone, grade, time, status: status as "NEW", source: source as "WEBSITE", courseId: ci >= 0 ? courses[ci].id : null, createdAt: new Date(Date.now() - ago * DAY_MS) },
    });
  }
  await db.settings.update({ where: { id: 1 }, data: { appCounter: n } });
  console.log("Seeded demo students (password: demo1234), activity, attempts and applications.");
}

// Demo students have a known password: never add them to a production database.
if (process.env.SEED_DEMO === "1" && process.env.NODE_ENV === "production") {
  console.error("Refusing to add demo data: NODE_ENV is production.");
  process.exit(1);
}

seedContent()
  .then(() => (process.env.SEED_DEMO === "1" ? seedDemo() : undefined))
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });

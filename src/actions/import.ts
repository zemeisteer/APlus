"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getAdmin, hashPassword, tempPassword } from "@/lib/auth";
import { getT, isLocale, L, LOCALES, type Locale } from "@/lib/i18n";
import { audit, can, isOffice, type Staff } from "@/lib/staff";
import { readTable } from "@/lib/table-io";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import {
  checkRows, guessMapping, KINDS, FIELDS, type AppRowData, type CheckedRow, type Kind, type Lookup, type Mapping,
  type PayRowData, type StudentRowData,
} from "@/lib/import-rules";

const MAX_ROWS = 5000;
const MAX_BYTES = 5 * 1024 * 1024;

const loc = (l: unknown): Locale => (isLocale(String(l)) ? (String(l) as Locale) : "uz");

/** Who may import what: students and applications are office work, payments need the payments area. */
async function allowed(kind: Kind): Promise<Staff> {
  const a = await getAdmin();
  if (!a) throw new Error("Not signed in");
  const ok = kind === "students" ? isOffice(a) : can(a, kind);
  if (!ok) throw new Error("Forbidden");
  return a;
}

export type ReadResult = { error?: string; headers?: string[]; rows?: string[][]; mapping?: Mapping };

/** Step 1: read the uploaded file and guess which column is which field. Nothing is saved. */
export async function readImportFile(_p: ReadResult, fd: FormData): Promise<ReadResult> {
  const kind = String(fd.get("kind")) as Kind;
  if (!KINDS.includes(kind)) return { error: "Bad kind" };
  await allowed(kind);
  const t = getT(loc(fd.get("locale")));
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES) return { error: t("io_bad_file") };
  let table: string[][];
  try {
    table = await readTable(file);
  } catch {
    return { error: t("io_bad_file") };
  }
  if (table.length < 2) return { error: t("io_bad_file") };
  const width = Math.max(...table.map((r) => r.length));
  const headers = Array.from({ length: width }, (_, i) => table[0][i] || `#${i + 1}`);
  const rows = table.slice(1).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ""));
  if (rows.length > MAX_ROWS) return { error: t("io_too_many") };
  return { headers, rows, mapping: guessMapping(kind, headers) };
}

async function lookup(): Promise<Lookup> {
  const [groups, courses, students] = await Promise.all([
    db.group.findMany({ select: { id: true, name: true } }),
    db.course.findMany({ select: { id: true, name: true } }),
    db.student.findMany({ select: { id: true, phone: true } }),
  ]);
  return {
    groups,
    courses: courses.map((c) => ({ id: c.id, names: LOCALES.map((l) => L(c.name, l)).filter(Boolean) })),
    students: new Map(students.map((s) => [s.phone, s.id])),
  };
}

export type ImportResult = {
  error?: string;
  checked?: { row: number; errors: string[] }[];
  ok?: number;
  bad?: number;
  done?: number;
  passwords?: { name: string; phone: string; password: string }[];
};

/**
 * Step 2 (dryRun) checks every row and reports errors per row; step 3 saves the rows without errors.
 * The rows come back from the browser, so they are checked again on the server before saving.
 */
export async function runImport(kind: Kind, rows: string[][], mapping: Mapping, dryRun: boolean, locale: string): Promise<ImportResult> {
  if (!KINDS.includes(kind)) return { error: "Bad kind" };
  const a = await allowed(kind);
  const lc = loc(locale);
  const t = getT(lc);
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) return { error: t("io_too_many") };
  const clean = rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "").slice(0, 4000)) : []));
  const map: Mapping = {};
  for (const f of FIELDS[kind]) {
    const v = Number(mapping?.[f.key]);
    map[f.key] = Number.isInteger(v) && v >= 0 ? v : -1;
  }
  const checked: CheckedRow[] = checkRows(kind, clean, map, await lookup(), t);
  const good = checked.filter((c) => c.data);
  const summary = { checked: checked.filter((c) => c.errors.length).map(({ row, errors }) => ({ row, errors })), ok: good.length, bad: checked.length - good.length };
  if (dryRun || !good.length) return summary;

  let done = 0;
  const passwords: ImportResult["passwords"] = [];
  if (kind === "students") {
    for (let i = 0; i < good.length; i += 8) {
      const chunk = good.slice(i, i + 8).map((c) => c.data as StudentRowData);
      const made = await Promise.all(
        chunk.map(async (d) => {
          const password = tempPassword();
          return { d, password, hash: await hashPassword(password) };
        }),
      );
      for (const { d, password, hash } of made) {
        // A phone taken since the check is skipped, not an error for the whole file.
        if (await db.student.findUnique({ where: { phone: d.phone }, select: { id: true } })) continue;
        const s = await db.student.create({
          data: {
            name: d.name, phone: d.phone, parentPhone: d.parentPhone, school: d.school, grade: d.grade,
            placementScore: d.placementScore, targetScore: d.targetScore, notes: d.notes,
            passwordHash: hash, mustChangePassword: true, groups: { create: d.groupIds.map((groupId) => ({ groupId })) },
          },
        });
        await db.application.updateMany({ where: { phone: d.phone, studentId: null }, data: { studentId: s.id } });
        passwords.push({ name: d.name, phone: d.phone, password });
        done++;
      }
    }
  } else if (kind === "applications") {
    const look = await lookup();
    for (const c of good) {
      const d = c.data as AppRowData;
      const st = await db.settings.upsert({
        where: { id: 1 },
        create: { ...DEFAULT_SETTINGS, appCounter: DEFAULT_SETTINGS.appCounter + 1 },
        update: { appCounter: { increment: 1 } },
      });
      await db.application.create({
        data: {
          ref: "A-" + st.appCounter, name: d.name, phone: d.phone, courseId: d.courseId, grade: d.grade, time: d.time,
          source: d.source as "PHONE", status: d.status as "NEW", note: d.note,
          studentId: look.students.get(d.phone) ?? null,
          ...(d.date ? { createdAt: new Date(`${d.date}T12:00:00+05:00`) } : {}),
        },
      });
      done++;
    }
  } else {
    for (const c of good) {
      const d = c.data as PayRowData;
      await db.payment.create({
        data: {
          studentId: d.studentId, courseId: d.courseId, months: d.months, amount: d.amount, method: d.method as "CASH",
          status: "PAID", paidAt: d.date ? new Date(`${d.date}T12:00:00+05:00`) : new Date(), reviewedById: a.id,
          adminNote: d.note || "import",
        },
      });
      done++;
    }
  }
  await audit(a, `import.${kind}`, `${done} rows`, `${summary.bad} skipped`);
  revalidatePath(`/${lc}/admin`, "layout");
  return { ...summary, done, passwords: kind === "students" ? passwords : undefined };
}

/**
 * Spreadsheet import rules for students, applications and payments: which fields exist, how file columns
 * are matched to them, and how each row is checked. Pure functions so they can be unit-tested.
 */
import { DICT, type DictKey } from "./i18n/dict";
import type { TFn } from "./i18n";
import { normalizePhone } from "./phone";

export const KINDS = ["students", "applications", "payments"] as const;
export type Kind = (typeof KINDS)[number];

type Field = { key: string; label: DictKey; required?: boolean; aliases: string[] };

export const FIELDS: Record<Kind, Field[]> = {
  students: [
    { key: "name", label: "fld_name", required: true, aliases: ["name", "full name", "student", "ism", "ism familiya", "fio", "имя", "фио", "ученик"] },
    { key: "phone", label: "fld_phone", required: true, aliases: ["phone", "telefon", "tel", "телефон", "mobile"] },
    { key: "parentPhone", label: "fld_parent_phone", aliases: ["parent phone", "parent", "ota-ona", "ota ona telefoni", "родитель", "телефон родителя"] },
    { key: "school", label: "fld_school", aliases: ["school", "maktab", "школа"] },
    { key: "grade", label: "fld_grade", aliases: ["grade", "sinf", "класс", "class"] },
    { key: "groups", label: "fld_groups", aliases: ["group", "groups", "guruh", "guruhlar", "группа", "группы"] },
    { key: "placementScore", label: "fld_placement", aliases: ["placement", "initial", "initial sat", "boshlang'ich", "стартовый"] },
    { key: "targetScore", label: "fld_target", aliases: ["target", "target score", "maqsad", "цель", "целевой"] },
    { key: "notes", label: "fld_notes", aliases: ["notes", "note", "izoh", "izohlar", "заметки", "комментарий"] },
  ],
  applications: [
    { key: "name", label: "fld_name", required: true, aliases: ["name", "full name", "ism", "ism familiya", "имя", "фио"] },
    { key: "phone", label: "fld_phone", required: true, aliases: ["phone", "telefon", "tel", "телефон"] },
    { key: "course", label: "fld_course", aliases: ["course", "kurs", "курс"] },
    { key: "grade", label: "fld_grade", aliases: ["grade", "sinf", "класс"] },
    { key: "time", label: "fld_time", aliases: ["time", "vaqt", "время", "preferred time"] },
    { key: "source", label: "app_source", aliases: ["source", "manba", "источник", "channel"] },
    { key: "status", label: "fld_status", aliases: ["status", "holat", "статус"] },
    { key: "date", label: "fld_date", aliases: ["date", "sana", "дата", "created"] },
    { key: "note", label: "fld_note", aliases: ["note", "notes", "izoh", "комментарий"] },
  ],
  payments: [
    { key: "phone", label: "fld_student_phone", required: true, aliases: ["phone", "student phone", "telefon", "телефон"] },
    { key: "amount", label: "fld_amount", required: true, aliases: ["amount", "sum", "summa", "сумма"] },
    { key: "date", label: "fld_paid_on", aliases: ["date", "paid", "paid on", "sana", "дата", "дата оплаты"] },
    { key: "course", label: "fld_course", aliases: ["course", "kurs", "курс"] },
    { key: "months", label: "fld_months", aliases: ["months", "oy", "oylar", "месяцы", "мес"] },
    { key: "method", label: "fld_method", aliases: ["method", "usul", "способ", "type"] },
    { key: "note", label: "fld_note", aliases: ["note", "admin note", "izoh", "комментарий"] },
  ],
};

export type Mapping = Record<string, number>; // field key -> column index, -1 = skipped

const fold = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ‘’'`ʻʼ"]/g, "").replace(/[_\-./]+/g, " ").replace(/\s+/g, " ").trim();

/** Matches file headers to fields by name (in Uzbek, English or Russian); unmatched fields are skipped. */
export function guessMapping(kind: Kind, headers: string[]): Mapping {
  const h = headers.map(fold);
  const used = new Set<number>();
  const m: Mapping = {};
  for (const f of FIELDS[kind]) {
    const names = [f.key.toLowerCase(), ...f.aliases, ...DICT[f.label]].map(fold);
    let idx = h.findIndex((x, i) => !used.has(i) && names.includes(x));
    if (idx < 0) idx = h.findIndex((x, i) => !used.has(i) && x !== "" && names.some((n) => n.length > 3 && (x.startsWith(n) || n.startsWith(x))));
    if (idx >= 0) used.add(idx);
    m[f.key] = idx;
  }
  return m;
}

/* ---------- value parsers ---------- */

/** Any spelling of a dictionary value ("Instagram", "Ofisga keldi", "Звонок", "WALK_IN") -> its key. */
function byLabel<K extends string>(raw: string, keys: readonly K[], prefix: string): K | null {
  const v = fold(raw);
  if (!v) return null;
  for (const k of keys) {
    const labels = [k, ...(DICT[(prefix + k) as DictKey] ?? [])].map(fold);
    if (labels.includes(v)) return k;
  }
  return null;
}

export const GRADES = ["g9", "g10", "g11", "g_grad", "g_other"] as const;
export function parseGrade(raw: string): (typeof GRADES)[number] | "" | null {
  const v = fold(raw);
  if (!v) return "";
  const k = byLabel(raw, GRADES, "");
  if (k) return k;
  const n = v.match(/\b(9|10|11)\b/);
  if (n) return `g${n[1]}` as "g9";
  if (/grad|bitir|выпуск/.test(v)) return "g_grad";
  if (/other|boshqa|друг/.test(v)) return "g_other";
  return null;
}

export const SOURCES = ["WEBSITE", "PHONE", "INSTAGRAM", "TELEGRAM", "WALK_IN", "OTHER"] as const;
export const parseSource = (raw: string) => (fold(raw) ? byLabel(raw, SOURCES, "src_") ?? (/insta/.test(fold(raw)) ? "INSTAGRAM" : /tg|telegr/.test(fold(raw)) ? "TELEGRAM" : null) : "PHONE");

export const APP_STATUS = ["NEW", "CONTACTED", "ENROLLED", "DECLINED"] as const;
export const parseAppStatus = (raw: string) => (fold(raw) ? byLabel(raw, APP_STATUS, "st_") : "NEW");

export const TIMES = ["time_m", "time_a", "time_e"] as const;
export function parseTime(raw: string) {
  const v = fold(raw);
  if (!v) return "time_a";
  const k = TIMES.find((x) => x === v || DICT[x].some((l) => fold(l) === v || fold(l).startsWith(v)));
  if (k) return k;
  if (/morn|ertal|утр/.test(v)) return "time_m";
  if (/even|kech|веч/.test(v)) return "time_e";
  if (/after|kundu|день/.test(v)) return "time_a";
  return null;
}

export const METHODS = ["CASH", "CARD", "CLICK", "PAYME"] as const;
export function parseMethod(raw: string) {
  const v = fold(raw);
  if (!v) return "CASH";
  const k = METHODS.find((m) => v === m.toLowerCase() || DICT[`m_${m}` as DictKey].some((l) => fold(l).startsWith(v) || v.startsWith(fold(l).split(" (")[0])));
  if (k) return k;
  if (/naqd|налич|cash/.test(v)) return "CASH";
  if (/card|karta|карт|transfer|перевод/.test(v)) return "CARD";
  return null;
}

/** YYYY-MM-DD, DD.MM.YYYY or DD/MM/YYYY; "" when empty, null when not a date. */
export function parseDay(raw: string): string | null {
  const v = raw.trim();
  if (!v) return "";
  let y: number, m: number, d: number;
  let r = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (r) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/))) [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || y < 2000 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "1 400 000", "1,400,000", "1400000 so'm" -> 1400000. */
export function parseMoney(raw: string): number | null {
  const v = raw.replace(/[\s ,']/g, "").replace(/(so.?m|sum|uzs|сум)$/i, "");
  if (!/^\d+(\.\d+)?$/.test(v)) return null;
  const n = Math.round(Number(v));
  return n > 0 ? n : null;
}

const parseInt0 = (raw: string) => (/^\d+$/.test(raw.trim()) ? Number(raw.trim()) : null);

/* ---------- row checks ---------- */

export type Lookup = {
  groups: { id: string; name: string }[];
  courses: { id: string; names: string[] }[];
  /** phone -> student id, for students that already exist */
  students: Map<string, string>;
};

export type StudentRowData = {
  name: string; phone: string; parentPhone: string; school: string; grade: string; groupIds: string[];
  placementScore: number | null; targetScore: number; notes: string;
};
export type AppRowData = {
  name: string; phone: string; courseId: string | null; grade: string; time: string; source: string; status: string; date: string; note: string;
};
export type PayRowData = { studentId: string; amount: number; date: string; courseId: string | null; months: number; method: string; note: string };
export type RowData = StudentRowData | AppRowData | PayRowData;
export type CheckedRow = { row: number; errors: string[]; data?: RowData };

export function checkRows(kind: Kind, rows: string[][], mapping: Mapping, look: Lookup, t: TFn): CheckedRow[] {
  const seen = new Set<string>();
  const label = (k: string) => t(FIELDS[kind].find((f) => f.key === k)!.label);
  const findCourse = (raw: string) => {
    const v = fold(raw);
    return look.courses.find((c) => c.names.some((n) => fold(n) === v))?.id ?? null;
  };
  return rows.map((r, i) => {
    const get = (k: string) => (mapping[k] >= 0 ? String(r[mapping[k]] ?? "").trim() : "");
    const errors: string[] = [];
    for (const f of FIELDS[kind]) if (f.required && !get(f.key)) errors.push(t("io_e_required", label(f.key)));
    const row = i + 2; // header is row 1 in the file
    if (errors.length) return { row, errors };

    if (kind === "students") {
      const phone = normalizePhone(get("phone"));
      if (!phone) errors.push(`${label("phone")}: ${t("io_e_phone")}`);
      else if (look.students.has(phone)) errors.push(t("io_e_phone_taken"));
      else if (seen.has(phone)) errors.push(t("io_e_dup"));
      if (phone) seen.add(phone);
      const pRaw = get("parentPhone");
      const parentPhone = pRaw ? normalizePhone(pRaw) : "";
      if (parentPhone === null) errors.push(`${label("parentPhone")}: ${t("io_e_phone")}`);
      const grade = parseGrade(get("grade"));
      if (grade === null) errors.push(t("io_e_value", label("grade"), get("grade")));
      const groupIds: string[] = [];
      for (const g of get("groups").split(/[,;]/).map((x) => x.trim()).filter(Boolean)) {
        const found = look.groups.find((x) => fold(x.name) === fold(g));
        if (found) groupIds.push(found.id);
        else errors.push(t("io_unknown_group", g));
      }
      const score = (k: string) => {
        const raw = get(k);
        if (!raw) return null;
        const n = parseInt0(raw);
        if (n === null || n < 400 || n > 1600) { errors.push(`${label(k)}: ${t("io_e_score")}`); return null; }
        return n;
      };
      const placementScore = score("placementScore");
      const targetScore = score("targetScore") ?? 1400;
      if (errors.length) return { row, errors };
      return {
        row, errors,
        data: { name: get("name").slice(0, 120), phone: phone!, parentPhone: parentPhone ?? "", school: get("school").slice(0, 160), grade: grade ?? "", groupIds: [...new Set(groupIds)], placementScore, targetScore, notes: get("notes").slice(0, 2000) },
      };
    }

    if (kind === "applications") {
      const phone = normalizePhone(get("phone"));
      if (!phone) errors.push(`${label("phone")}: ${t("io_e_phone")}`);
      const courseRaw = get("course");
      const courseId = courseRaw ? findCourse(courseRaw) : null;
      if (courseRaw && !courseId && !/^(-|—|not sure|bilmayman|не знаю)/i.test(courseRaw)) errors.push(t("io_unknown_course", courseRaw));
      const grade = parseGrade(get("grade"));
      if (grade === null) errors.push(t("io_e_value", label("grade"), get("grade")));
      const time = parseTime(get("time"));
      if (!time) errors.push(t("io_e_value", label("time"), get("time")));
      const source = parseSource(get("source"));
      if (!source) errors.push(t("io_e_value", label("source"), get("source")));
      const status = parseAppStatus(get("status"));
      if (!status) errors.push(t("io_e_value", label("status"), get("status")));
      const date = parseDay(get("date"));
      if (date === null) errors.push(`${label("date")}: ${t("io_e_date")}`);
      if (errors.length) return { row, errors };
      return {
        row, errors,
        data: { name: get("name").slice(0, 120), phone: phone!, courseId, grade: grade || "g_other", time: time!, source: source!, status: status!, date: date!, note: get("note").slice(0, 1000) },
      };
    }

    // payments
    const phone = normalizePhone(get("phone"));
    const studentId = phone ? look.students.get(phone) : undefined;
    if (!phone) errors.push(`${label("phone")}: ${t("io_e_phone")}`);
    else if (!studentId) errors.push(t("io_e_student"));
    const amount = parseMoney(get("amount"));
    if (amount === null) errors.push(t("io_e_number", label("amount")));
    const date = parseDay(get("date"));
    if (date === null) errors.push(`${label("date")}: ${t("io_e_date")}`);
    const courseRaw = get("course");
    const courseId = courseRaw ? findCourse(courseRaw) : null;
    if (courseRaw && !courseId) errors.push(t("io_unknown_course", courseRaw));
    const monthsRaw = get("months");
    const months = monthsRaw ? parseInt0(monthsRaw) : 1;
    if (months === null || months < 1 || months > 24) errors.push(t("io_e_number", label("months")));
    const method = parseMethod(get("method"));
    if (!method) errors.push(t("io_e_value", label("method"), get("method")));
    if (errors.length) return { row, errors };
    return { row, errors, data: { studentId: studentId!, amount: amount!, date: date!, courseId, months: months!, method: method!, note: get("note").slice(0, 300) } };
  });
}

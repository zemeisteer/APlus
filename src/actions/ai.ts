"use server";
import { revalidatePath } from "next/cache";
import { getAdmin } from "@/lib/auth";
import { overLimit } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { audit, can } from "@/lib/staff";
import { getT, isLocale, type Locale } from "@/lib/i18n";
import { AiError, aiEnabled, extractQuestionsFromPdf, generateQuestions, translateTexts, type DraftQuestion, type ImageMime } from "@/lib/ai";
import { loadKeys } from "@/lib/keys";

export type TranslateResult = { error?: string; result?: Record<string, Record<Locale, string>> };

/** Fills the other two languages of multilingual fields. Staff who edit site texts, courses, tests or questions only. */
export async function translateFields(texts: Record<string, string>, from: string): Promise<TranslateResult> {
  const a = await getAdmin();
  if (!a || !(["content", "courses", "tests", "questions", "settings"] as const).some((x) => can(a, x))) return { error: "Forbidden" };
  await loadKeys();
  if (!aiEnabled()) return { error: "off" };
  if (!isLocale(from)) return { error: "Bad language" };
  if (await overLimit(["ai", a.id])) return { error: getT(from)("err_ai_many") };
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(texts ?? {}).slice(0, 40)) clean[String(k).slice(0, 60)] = String(v ?? "").slice(0, 8000);
  try {
    return { result: await translateTexts(clean, from) };
  } catch (e) {
    console.error("translate failed", e);
    return { error: e instanceof AiError ? e.message : "failed" };
  }
}

/* ---------- AI-made questions (always saved as drafts) ---------- */

export type AiQState = { error?: string; created?: number };

const SECTIONS = ["RW", "MATH"] as const;
const LEVELS = ["EASY", "MEDIUM", "HARD"] as const;
const pickOf = <T extends string>(list: readonly T[], v: FormDataEntryValue | null): T | undefined => list.find((x) => x === v);

async function questionStaff() {
  const a = await getAdmin();
  if (!a || !can(a, "questions")) return null;
  return a;
}

async function saveDrafts(list: DraftQuestion[], origin: "ai" | "pdf") {
  if (!list.length) return 0;
  const r = await db.question.createMany({
    data: list.map((q) => ({
      section: q.section, type: q.type, passage: q.passage, stem: q.stem, options: q.options, answer: q.answer,
      difficulty: q.difficulty, topic: q.topic.slice(0, 80),
      explanation: { en: q.explanation, uz: "", ru: "" },
      draft: true, origin,
    })),
  });
  return r.count;
}

function failText(e: unknown, locale: Locale) {
  console.error("AI questions failed", e);
  return getT(locale)("ai_fail", e instanceof AiError ? e.message : "error");
}

export async function generateDrafts(_p: AiQState, fd: FormData): Promise<AiQState> {
  const locale: Locale = isLocale(String(fd.get("locale"))) ? (String(fd.get("locale")) as Locale) : "uz";
  const t = getT(locale);
  const a = await questionStaff();
  if (!a) return { error: "Forbidden" };
  await loadKeys();
  if (!aiEnabled()) return { error: t("ai_off") };
  if (await overLimit(["ai", a.id])) return { error: t("err_ai_many") };
  const topic = String(fd.get("topic") ?? "").trim().slice(0, 120);
  const section = pickOf(SECTIONS, fd.get("section"));
  const difficulty = pickOf(LEVELS, fd.get("difficulty"));
  const count = Math.max(1, Math.min(20, Number(fd.get("count")) || 5));
  if (!topic || !section || !difficulty) return { error: t("q_topic_req") };
  try {
    const list = await generateQuestions({ topic, section, difficulty, count, extra: String(fd.get("extra") ?? "") });
    const n = await saveDrafts(list, "ai");
    await audit(a, "question.ai_generate", `${n}`, `${section} ${difficulty} ${topic}`);
    revalidatePath(`/${locale}/admin/questions`);
    return n ? { created: n } : { error: t("ai_none") };
  } catch (e) {
    return { error: failText(e, locale) };
  }
}

function sniffShot(b: Buffer): ImageMime | null {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

export async function extractDrafts(_p: AiQState, fd: FormData): Promise<AiQState> {
  const locale: Locale = isLocale(String(fd.get("locale"))) ? (String(fd.get("locale")) as Locale) : "uz";
  const t = getT(locale);
  const a = await questionStaff();
  if (!a) return { error: "Forbidden" };
  await loadKeys();
  if (!aiEnabled()) return { error: t("ai_off") };
  if (await overLimit(["ai", a.id])) return { error: t("err_ai_many") };
  const file = fd.get("pdf");
  if (!(file instanceof File) || !file.size || file.size > 20 * 1024 * 1024) return { error: t("ai_bad_pdf") };
  const buf = Buffer.from(await file.arrayBuffer());
  // A PDF, or a screenshot (PNG / JPEG / WEBP, up to 5 MB): checked by the file's first bytes, not its name.
  const image = sniffShot(buf);
  if (buf.subarray(0, 5).toString("latin1") !== "%PDF-" && !(image && buf.length <= 5 * 1024 * 1024)) return { error: t("ai_bad_pdf") };
  try {
    const list = await extractQuestionsFromPdf(buf, { section: pickOf(SECTIONS, fd.get("section")), extra: String(fd.get("extra") ?? ""), image: image ?? undefined });
    const n = await saveDrafts(list, "pdf");
    await audit(a, image ? "question.ai_image" : "question.ai_pdf", `${n}`, file.name.slice(0, 100));
    revalidatePath(`/${locale}/admin/questions`);
    return n ? { created: n } : { error: t("ai_none") };
  } catch (e) {
    return { error: failText(e, locale) };
  }
}

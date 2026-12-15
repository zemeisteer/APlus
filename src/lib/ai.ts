import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { BetaContentBlockParam, BetaMessage } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import * as z from "zod/v4";
import { LOCALES, type Locale } from "./i18n";
import { key } from "@/lib/keys";

/**
 * Claude features of the admin panel: translating multilingual fields, writing SAT questions and pulling
 * questions out of a PDF. The key stays on the server (ANTHROPIC_API_KEY, from the environment or saved encrypted in the
 * admin panel); without it these features are
 * hidden, like Click and Payme without their keys.
 */

export const aiEnabled = () => !!key("ANTHROPIC_API_KEY")?.trim();
export const aiModel = () => key("AI_MODEL")?.trim() || "claude-opus-5-5";

/** Models that accept the server-side refusal fallback ("default" routing). */
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-opus-5", "claude-fable-5-2", "claude-fable-5-1", "claude-sonnet-5-5"]);

type Client = Pick<Anthropic, "beta">;
let testClient: Client | null = null;
/** Unit tests swap in a fake client; nothing else calls this. */
export function setAiClientForTests(c: Client | null) {
  testClient = c;
}
let real: { key: string; c: Anthropic } | null = null;
function client(): Client {
  if (testClient) return testClient;
  const apiKey = key("ANTHROPIC_API_KEY").trim();
  // A key changed in the admin panel takes effect without a restart.
  if (!real || real.key !== apiKey) real = { key: apiKey, c: new Anthropic({ apiKey, maxRetries: 2, timeout: 10 * 60 * 1000 }) };
  return real.c;
}

export class AiError extends Error {}

/** One request with a JSON schema for the answer; streamed so long answers do not time out. */
async function askJson<T>(schema: z.ZodType<T>, system: string, content: BetaContentBlockParam[], maxTokens: number, effort: "low" | "medium" | "high"): Promise<T> {
  if (!aiEnabled() && !testClient) throw new AiError("AI is not configured");
  const model = aiModel();
  const fallback = FALLBACK_MODELS.has(model);
  let msg: BetaMessage;
  try {
    const stream = client().beta.messages.stream({
      model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content }],
      thinking: { type: "adaptive" },
      output_config: { effort, format: zodOutputFormat(schema as z.ZodType<T>) as unknown as { type: "json_schema"; schema: Record<string, unknown> } },
      ...(fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    });
    msg = await stream.finalMessage();
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new AiError("invalid API key");
    if (e instanceof Anthropic.RateLimitError) throw new AiError("rate limited, try again in a minute");
    if (e instanceof Anthropic.BadRequestError) throw new AiError(e.message.slice(0, 200));
    if (e instanceof Anthropic.APIError) throw new AiError(`API error ${e.status ?? ""}`.trim());
    throw new AiError(e instanceof Error ? e.message.slice(0, 200) : "request failed");
  }
  if (msg.stop_reason === "refusal") throw new AiError("the request was declined");
  if (msg.stop_reason === "max_tokens") throw new AiError("the answer was too long; ask for fewer items");
  const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AiError("the answer was not valid JSON");
  }
  const r = schema.safeParse(parsed);
  if (!r.success) throw new AiError("the answer did not match the expected shape");
  return r.data;
}

/* ---------- translation ---------- */

const LANG_NAME: Record<Locale, string> = { uz: "Uzbek (Latin script)", en: "English", ru: "Russian" };

/**
 * Translates short site texts from one language to the others. Keys are kept; empty texts stay empty.
 * Returns { key: { uz, en, ru } } including the source language unchanged.
 */
export async function translateTexts(texts: Record<string, string>, from: Locale): Promise<Record<string, Record<Locale, string>>> {
  const keys = Object.keys(texts).filter((k) => texts[k].trim());
  const to = LOCALES.filter((l) => l !== from);
  const out: Record<string, Record<Locale, string>> = {};
  for (const k of Object.keys(texts)) out[k] = { uz: "", en: "", ru: "", [from]: texts[k] } as Record<Locale, string>;
  if (!keys.length) return out;
  const Item = z.object({ key: z.string(), ...Object.fromEntries(to.map((l) => [l, z.string()])) } as Record<string, z.ZodString>);
  const schema = z.object({ items: z.array(Item) });
  const system = [
    "You translate website and admin texts for A+ Academy, an SAT preparation centre in Tashkent, Uzbekistan.",
    `Translate from ${LANG_NAME[from]} into ${to.map((l) => LANG_NAME[l]).join(" and ")}.`,
    "Uzbek must be written in the Latin script with the apostrophe-like letters o‘ and g‘ (use the ‘ character) and the ’ sign.",
    "Keep the meaning, tone and length close to the source. Keep line breaks, numbers, prices, phone numbers, URLs,",
    "brand names (A+ Academy, SAT, Click, Payme, Telegram, Instagram, Desmos) and math written between \\( and \\) unchanged.",
    "Return every key you were given, translated.",
  ].join(" ");
  const res = await askJson(schema, system, [{ type: "text", text: JSON.stringify(keys.map((k) => ({ key: k, text: texts[k] }))) }], 16000, "low");
  for (const it of res.items as Record<string, string>[]) {
    if (!out[it.key]) continue;
    for (const l of to) out[it.key][l] = String(it[l] ?? "");
  }
  return out;
}

/* ---------- questions ---------- */

export type DraftQuestion = {
  section: "RW" | "MATH";
  type: "MCQ" | "NUM";
  passage: string;
  stem: string;
  options: string[];
  answer: string;
  explanation: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topic: string;
};

const QSchema = z.object({
  section: z.enum(["RW", "MATH"]),
  type: z.enum(["MCQ", "NUM"]),
  passage: z.string(),
  stem: z.string(),
  options: z.array(z.string()),
  answer: z.string(),
  explanation: z.string(),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
  topic: z.string(),
});
const QList = z.object({ questions: z.array(QSchema) });

const FORMAT_RULES = [
  "Format rules:",
  "- Write math inline between \\( and \\), for example \\(x^2 + 3x = 10\\) or \\(\\frac{3}{4}\\). Never use $ signs.",
  "- Multiple-choice (type MCQ): exactly four options, without letters such as 'A)'. answer is the index of the correct option as text: \"0\", \"1\", \"2\" or \"3\".",
  "- Student-produced response (type NUM, Math only): options is an empty list and answer is the exact value as text, e.g. \"12\", \"3/4\" or \"-2.5\".",
  "- Reading and Writing questions put the text the student reads in passage; Math questions usually leave passage empty.",
  "- explanation: 2-4 sentences in English that show why the answer is right.",
  "- topic: a short SAT skill name such as Linear equations, Quadratics, Ratios and rates, Geometry, Words in context, Transitions, Boundaries, Central ideas, Inferences.",
].join("\n");

/** Cleans up what the model returned so it fits the question bank; drops questions that do not. */
export function normalizeDrafts(list: DraftQuestion[]): DraftQuestion[] {
  const out: DraftQuestion[] = [];
  for (const q of list) {
    const stem = q.stem.trim();
    if (!stem) continue;
    const type = q.section === "RW" ? "MCQ" : q.type;
    const options = type === "MCQ" ? q.options.map((o) => o.replace(/^\s*\(?[A-Da-d][).:]\s+/, "").trim()) : [];
    let answer = q.answer.trim();
    if (type === "MCQ") {
      if (options.length !== 4 || options.some((o) => !o)) continue;
      const letter = "ABCD".indexOf(answer.toUpperCase());
      if (answer.length === 1 && letter >= 0) answer = String(letter);
      if (!/^[0-3]$/.test(answer)) continue;
    } else if (!/^-?\d+(\.\d+)?(\/\d+)?$/.test(answer)) continue;
    out.push({
      section: q.section, type, passage: q.passage.trim(), stem, options, answer,
      explanation: q.explanation.trim(), difficulty: q.difficulty, topic: q.topic.trim().slice(0, 60) || "General",
    });
  }
  return out;
}

/** Writes new SAT-style questions on a topic. They are saved as drafts for an admin to review. */
export async function generateQuestions(p: { topic: string; section: "RW" | "MATH"; difficulty: "EASY" | "MEDIUM" | "HARD"; count: number; extra?: string }): Promise<DraftQuestion[]> {
  const count = Math.max(1, Math.min(20, Math.round(p.count)));
  const system = [
    "You write original practice questions in the style of the digital SAT for A+ Academy, an SAT preparation centre.",
    "Questions must be correct, unambiguous and have exactly one right answer. Check every answer before you return it.",
    "Do not copy questions from real College Board tests.",
    FORMAT_RULES,
  ].join("\n");
  const ask = [
    `Write ${count} ${p.section === "RW" ? "Reading and Writing" : "Math"} questions.`,
    `Topic: ${p.topic}.`,
    `Difficulty: ${p.difficulty.toLowerCase()} (set difficulty to ${p.difficulty} on every question).`,
    `Section: ${p.section} on every question.`,
    p.section === "MATH" ? "Make about one in four of them student-produced response (NUM) questions." : "All of them are multiple choice (MCQ).",
    p.extra?.trim() ? `Extra instructions from the teacher: ${p.extra.trim().slice(0, 1000)}` : "",
  ].filter(Boolean).join("\n");
  const res = await askJson(QList, system, [{ type: "text", text: ask }], 32000, "medium");
  return normalizeDrafts(res.questions.map((q) => ({ ...q, section: p.section, difficulty: p.difficulty }))).slice(0, count);
}

export type ImageMime = "image/png" | "image/jpeg" | "image/webp";

/** Pulls the questions out of a PDF or a screenshot (a worksheet or a practice test). They are saved as drafts. */
export async function extractQuestionsFromPdf(pdf: Buffer, hint: { section?: "RW" | "MATH"; extra?: string; image?: ImageMime }): Promise<DraftQuestion[]> {
  const system = [
    "You turn SAT practice material from a PDF into structured questions for a question bank.",
    "Copy each question's wording, passage and options exactly as printed; fix only obvious OCR mistakes.",
    "If the PDF has an answer key, use it. If not, solve the question yourself and give the correct answer.",
    "If the PDF has explanations, use them; if not, write a short one. Estimate difficulty (EASY, MEDIUM or HARD) and a topic.",
    "Skip anything that is not a complete question (headers, directions, page numbers). Questions that need a picture you cannot describe in text are skipped too.",
    FORMAT_RULES,
  ].join("\n");
  const ask = [
    `Extract every question from this ${hint.image ? "screenshot" : "PDF"}.`,
    hint.section ? `All questions are ${hint.section === "RW" ? "Reading and Writing (RW)" : "Math (MATH)"}.` : "Decide the section (RW or MATH) for each question.",
    hint.extra?.trim() ? `Notes from the teacher: ${hint.extra.trim().slice(0, 1000)}` : "",
  ].filter(Boolean).join("\n");
  const res = await askJson(
    QList,
    system,
    [
      hint.image
        ? { type: "image", source: { type: "base64", media_type: hint.image, data: pdf.toString("base64") } }
        : { type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf.toString("base64") } },
      { type: "text", text: ask },
    ],
    64000,
    "medium",
  );
  return normalizeDrafts(hint.section ? res.questions.map((q) => ({ ...q, section: hint.section! })) : res.questions);
}

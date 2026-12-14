"use server";
import { getAdmin } from "@/lib/auth";
import { can } from "@/lib/staff";
import { isLocale, type Locale } from "@/lib/i18n";
import { AiError, aiEnabled, translateTexts } from "@/lib/ai";

export type TranslateResult = { error?: string; result?: Record<string, Record<Locale, string>> };

/** Fills the other two languages of multilingual fields. Staff who edit site texts, courses, tests or questions only. */
export async function translateFields(texts: Record<string, string>, from: string): Promise<TranslateResult> {
  const a = await getAdmin();
  if (!a || !(["content", "courses", "tests", "questions", "settings"] as const).some((x) => can(a, x))) return { error: "Forbidden" };
  if (!aiEnabled()) return { error: "off" };
  if (!isLocale(from)) return { error: "Bad language" };
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(texts ?? {}).slice(0, 40)) clean[String(k).slice(0, 60)] = String(v ?? "").slice(0, 8000);
  try {
    return { result: await translateTexts(clean, from) };
  } catch (e) {
    console.error("translate failed", e);
    return { error: e instanceof AiError ? e.message : "failed" };
  }
}

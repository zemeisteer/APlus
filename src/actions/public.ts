"use server";
import { z } from "zod";
import { after } from "next/server";
import { notifyStaff, siteUrl } from "@/lib/telegram";
import { db } from "@/lib/db";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { getT, isLocale, L } from "@/lib/i18n";
import { answerLabel, isCorrect } from "@/lib/scoring";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { checkStamp, hasLink } from "@/lib/form-guard";
import { clientIp, overLimit } from "@/lib/rate-limit";

export type ApplyState = { ok?: { ref: string }; errors?: { name?: string; phone?: string; form?: string } };

const Grades = ["g9", "g10", "g11", "g_grad", "g_other"] as const;
const Times = ["time_m", "time_a", "time_e"] as const;

export async function submitApplication(_prev: ApplyState, fd: FormData): Promise<ApplyState> {
  const locale = String(fd.get("locale"));
  const t = getT(isLocale(locale) ? locale : "uz");
  const name = String(fd.get("name") || "").trim().slice(0, 120);
  const phone = normalizePhone(String(fd.get("phone") || ""));
  const errors: ApplyState["errors"] = {};
  if (name.length < 2) errors.name = t("err_name");
  if (!phone) errors.phone = t("err_phone");
  if (errors.name || errors.phone) return { errors };
  // Field errors above save nothing, so they may come first. A filled hidden field or an instant post
  // is a bot: it gets a normal-looking answer and nothing is saved.
  const stamp = checkStamp(fd.get("ft"));
  if (String(fd.get("website") || "") || stamp === "fast") return { ok: { ref: "A-0" } };
  if (stamp === "bad") return { errors: { form: t("err_reload") } };
  const note = String(fd.get("note") || "").trim().slice(0, 1000);
  if (hasLink(name) || hasLink(note)) return { errors: { form: t("err_links") } };
  if (await overLimit(["apply", await clientIp()])) return { errors: { form: t("err_too_many") } };
  const grade = z.enum(Grades).catch("g_other").parse(fd.get("grade"));
  const time = z.enum(Times).catch("time_a").parse(fd.get("time"));
  const courseIdRaw = String(fd.get("course") || "");
  const course = courseIdRaw ? await db.course.findFirst({ where: { id: courseIdRaw, active: true }, select: { id: true } }) : null;
  try {
    const ref = await db.$transaction(async (tx) => {
      const s = await tx.settings.upsert({
        where: { id: 1 },
        create: { ...DEFAULT_SETTINGS, appCounter: DEFAULT_SETTINGS.appCounter + 1 },
        update: { appCounter: { increment: 1 } },
      });
      const ref = "A-" + s.appCounter;
      const existing = await tx.student.findUnique({ where: { phone: phone! }, select: { id: true } });
      await tx.application.create({
        data: { ref, name, phone: phone!, grade, time, note, courseId: course?.id ?? null, studentId: existing?.id ?? null },
      });
      return ref;
    });
    // Tell staff on Telegram once the visitor already has their answer.
    const courseName = course ? await db.course.findUnique({ where: { id: course.id }, select: { name: true } }) : null;
    after(() =>
      notifyStaff([
        `🆕 ${ref}`,
        ["Ism", name],
        ["Telefon", formatPhone(phone!)],
        ["Kurs", courseName ? L(courseName.name, "uz") : "—"],
        ["Sinf / vaqt", `${getT("uz")(grade)} · ${getT("uz")(time)}`],
        ...(note ? [["Izoh", note] as [string, string]] : []),
        ...(siteUrl() ? [["Admin", `${siteUrl()}/uz/admin/applications`] as [string, string]] : []),
      ]),
    );
    return { ok: { ref } };
  } catch {
    return { errors: { form: t("err_generic") } };
  }
}

export type WarmupResult = { correct: boolean; answer: string; explanation: string } | null;

/** Checks the home page warm-up question without sending the answer to the browser in advance. */
export async function checkWarmup(questionId: string, choice: number, locale: string): Promise<WarmupResult> {
  const q = await db.question.findUnique({ where: { id: questionId } });
  if (!q || q.type !== "MCQ") return null;
  return {
    correct: isCorrect(q, String(choice)),
    answer: answerLabel(q.type, q.answer),
    explanation: L(q.explanation, isLocale(locale) ? locale : "uz"),
  };
}

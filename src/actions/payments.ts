"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { getAdmin, getStudent } from "@/lib/auth";
import { getT, isLocale, type Locale } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { clickUrl, enabledMethods, paymeUrl } from "@/lib/pay/config";
import { announcePayment, emailPaymentResult, markPaid } from "@/lib/pay/paid";
import { readImage } from "@/lib/images";
import { audit, can } from "@/lib/staff";

export type PayState = { error?: string };

const loc = (fd: FormData): Locale => {
  const l = String(fd.get("locale"));
  return isLocale(l) ? l : "uz";
};

async function origin() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

async function goToProvider(p: { id: string; number: number; amount: number; method: string }, locale: Locale): Promise<never> {
  const back = `${await origin()}/${locale}/cabinet/payments/${p.id}?back=1`;
  if (p.method === "CLICK") redirect(clickUrl(p, back));
  if (p.method === "PAYME") redirect(paymeUrl(p, back, locale));
  redirect(`/${locale}/cabinet/payments/${p.id}`);
}

/** A student starts a payment for a course. */
export async function createPayment(_p: PayState, fd: FormData): Promise<PayState> {
  const locale = loc(fd);
  const t = getT(locale);
  const s = await getStudent();
  if (!s) redirect(`/${locale}/login`);
  const settings = await getSettings();
  const methods = enabledMethods(settings);
  const method = z.enum(["CARD", "CLICK", "PAYME"]).safeParse(fd.get("method"));
  if (!method.success || !methods.includes(method.data)) return { error: t("pay_err_method") };
  const course = await db.course.findFirst({ where: { id: String(fd.get("courseId") || ""), active: true } });
  if (!course || course.price <= 0) return { error: t("pay_err_course") };
  const months = Math.max(1, Math.min(Math.max(1, course.months), Math.round(Number(fd.get("months")) || 1)));
  const open = await db.payment.count({ where: { studentId: s.id, status: { in: ["PENDING", "REVIEW"] } } });
  if (open >= 5) return { error: t("pay_err_open") };
  const p = await db.payment.create({
    data: { studentId: s.id, courseId: course.id, months, amount: course.price * months, method: method.data },
  });
  revalidatePath(`/${locale}/cabinet/payments`);
  return goToProvider(p, locale);
}

/** Continue an unpaid Click/Payme payment. */
export async function continuePayment(fd: FormData) {
  const locale = loc(fd);
  const s = await getStudent();
  if (!s) redirect(`/${locale}/login`);
  const p = await db.payment.findUnique({ where: { id: String(fd.get("id") || "") } });
  if (!p || p.studentId !== s.id || p.status !== "PENDING") redirect(`/${locale}/cabinet/payments`);
  await goToProvider(p, locale);
}

export async function cancelMyPayment(fd: FormData) {
  const locale = loc(fd);
  const s = await getStudent();
  if (!s) redirect(`/${locale}/login`);
  const id = String(fd.get("id") || "");
  const busy = await db.paymeTx.count({ where: { paymentId: id, state: 1 } });
  if (!busy) await db.payment.updateMany({ where: { id, studentId: s.id, status: "PENDING", clickTransId: null }, data: { status: "CANCELLED" } });
  revalidatePath(`/${locale}/cabinet/payments`);
  redirect(`/${locale}/cabinet/payments`);
}

/** Card transfer: the student uploads the receipt screenshot. */
export async function uploadReceipt(_p: PayState, fd: FormData): Promise<PayState> {
  const locale = loc(fd);
  const t = getT(locale);
  const s = await getStudent();
  if (!s) redirect(`/${locale}/login`);
  const p = await db.payment.findUnique({ where: { id: String(fd.get("id") || "") } });
  if (!p || p.studentId !== s.id || p.method !== "CARD" || !["PENDING", "REVIEW", "REJECTED"].includes(p.status)) return { error: t("pay_err_state") };
  const img = await readImage(fd.get("file"), 5 * 1024 * 1024, false);
  if (!img) return { error: t("pay_err_img") };
  const asset = await db.asset.create({ data: { mime: img.mime, size: img.size, data: img.data, private: true, ownerId: s.id } });
  await db.payment.update({
    where: { id: p.id },
    data: { screenshotId: asset.id, status: "REVIEW", note: String(fd.get("note") || "").trim().slice(0, 300), adminNote: "" },
  });
  if (p.screenshotId) await db.asset.deleteMany({ where: { id: p.screenshotId, private: true } });
  after(() => announcePayment(p.id, "🧾 Yangi chek (karta orqali)"));
  revalidatePath(`/${locale}/cabinet/payments`, "layout");
  revalidatePath(`/${locale}/admin`, "layout");
  return {};
}

/* ---------- staff ---------- */

/** Administrators and managers (the "payments" area). */
async function payAdmin() {
  const a = await getAdmin();
  if (!a || !can(a, "payments")) throw new Error("Forbidden");
  return a;
}

export async function approvePayment(id: string, locale: string) {
  const a = await payAdmin();
  if (await markPaid(db, id, { reviewedById: a.id })) {
    const p = await db.payment.findUnique({ where: { id } });
    await audit(a, "payment.approve", `#${p?.number}`, `${p?.amount}`);
    after(() => emailPaymentResult(id));
  }
  revalidatePath(`/${locale}/admin`, "layout");
}

export async function rejectPayment(fd: FormData) {
  const a = await payAdmin();
  const locale = loc(fd);
  const id = String(fd.get("id") || "");
  const reason = String(fd.get("reason") || "").trim().slice(0, 300);
  const r = await db.payment.updateMany({ where: { id, status: "REVIEW" }, data: { status: "REJECTED", adminNote: reason, reviewedById: a.id } });
  if (r.count) {
    const p = await db.payment.findUnique({ where: { id } });
    await audit(a, "payment.reject", `#${p?.number}`, reason);
    after(() => emailPaymentResult(id));
  }
  revalidatePath(`/${locale}/admin`, "layout");
}

/** Cash paid at the center, recorded by an administrator. */
export async function addCashPayment(_p: PayState, fd: FormData): Promise<PayState & { ok?: boolean }> {
  const a = await payAdmin();
  const locale = loc(fd);
  const t = getT(locale);
  const studentId = String(fd.get("studentId") || "");
  const student = await db.student.findUnique({ where: { id: studentId } });
  const amount = Math.round(Number(String(fd.get("amount") || "").replace(/\s/g, "")));
  if (!student || !Number.isFinite(amount) || amount <= 0) return { error: t("pay_err_cash") };
  const course = await db.course.findUnique({ where: { id: String(fd.get("courseId") || "") } });
  const months = Math.max(1, Math.min(24, Math.round(Number(fd.get("months")) || 1)));
  // The day the money was received (defaults to now); a date in the future is not accepted.
  const dayRaw = String(fd.get("paidOn") || "");
  let paidAt = new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(dayRaw)) {
    const d = new Date(`${dayRaw}T12:00:00+05:00`);
    if (!isNaN(d.getTime()) && d.getTime() <= Date.now() + 864e5) paidAt = d;
  }
  const p = await db.payment.create({
    data: {
      studentId, courseId: course?.id ?? null, months, amount, method: "CASH", status: "PAID", paidAt,
      reviewedById: a.id, adminNote: String(fd.get("note") || "").trim().slice(0, 300),
    },
  });
  await audit(a, "payment.cash", `#${p.number}`, `${student.name} ${amount}`);
  revalidatePath(`/${locale}/admin`, "layout");
  return { ok: true };
}

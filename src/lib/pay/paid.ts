import "server-only";
import { db } from "../db";
import { formatPhone } from "../phone";
import { getT, L, LOCALES, money } from "../i18n";
import { sendMail } from "../mailer";
import { notifyStaff, siteUrl } from "../telegram";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient | typeof db;

/** Marks a payment paid (idempotent). Returns true only for the call that changed it. */
export async function markPaid(tx: Tx, paymentId: string, extra: Prisma.PaymentUpdateManyMutationInput = {}): Promise<boolean> {
  const r = await tx.payment.updateMany({
    where: { id: paymentId, status: { in: ["PENDING", "REVIEW"] } },
    data: { ...extra, status: "PAID", paidAt: new Date() },
  });
  return r.count === 1;
}

export async function announcePayment(paymentId: string, headline: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: { student: true } });
  if (!p) return;
  const course = p.courseId ? await db.course.findUnique({ where: { id: p.courseId } }) : null;
  await notifyStaff([
    `${headline} #${p.number}`,
    ["O‘quvchi", `${p.student.name} · ${formatPhone(p.student.phone)}`],
    ["Summa", `${p.amount.toLocaleString("ru-RU")} so‘m`],
    ["Kurs", course ? `${L(course.name, "uz")} · ${p.months} oy` : "—"],
    ["Usul", p.method],
    ...(siteUrl() ? [["Admin", `${siteUrl()}/uz/admin/payments`] as [string, string]] : []),
  ]);
}

/** Tells the student by email (if they confirmed one) that a payment was approved or rejected. Never throws. */
export async function emailPaymentResult(paymentId: string) {
  try {
    const p = await db.payment.findUnique({ where: { id: paymentId }, include: { student: true } });
    if (!p?.student.email || !p.student.emailVerifiedAt || (p.status !== "PAID" && p.status !== "REJECTED")) return;
    const ok = p.status === "PAID";
    // The student's language is not stored, so the message is in all three.
    const parts = LOCALES.map((l) => {
      const t = getT(l);
      return ok ? t("mail_pay_ok_body", p.number, money(p.amount, l)) : t("mail_pay_rej_body", p.number, p.adminNote || "—");
    });
    const subject = LOCALES.map((l) => getT(l)(ok ? "mail_pay_ok_subj" : "mail_pay_rej_subj")).join(" · ");
    const link = siteUrl() ? `\n\n${siteUrl()}/uz/cabinet/payments/${p.id}` : "";
    await sendMail({ to: p.student.email, subject, text: parts.join("\n\n") + link });
  } catch (e) {
    console.error("emailPaymentResult", e);
  }
}

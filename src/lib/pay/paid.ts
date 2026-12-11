import "server-only";
import { db } from "../db";
import { formatPhone } from "../phone";
import { L } from "../i18n";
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

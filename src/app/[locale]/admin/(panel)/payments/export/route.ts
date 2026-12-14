import { db } from "@/lib/db";
import { getAdmin } from "@/lib/auth";
import { can } from "@/lib/staff";
import { getT, isLocale, L } from "@/lib/i18n";
import { matchesQuery } from "@/lib/admin-stats";

const STAT = ["PENDING", "REVIEW", "PAID", "REJECTED", "CANCELLED", "REFUNDED"] as const;
const METH = ["CARD", "CLICK", "PAYME", "CASH"] as const;

/** Payments as CSV for accounting; same filters as the payments page. */
export async function GET(req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const a = await getAdmin();
  if (!a) return new Response("Unauthorized", { status: 401 });
  if (!can(a, "payments")) return new Response("Forbidden", { status: 403 });
  const { locale: l } = await params;
  const locale = isLocale(l) ? l : "uz";
  const t = getT(locale);
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const s = url.searchParams.get("s") ?? "";
  const m = url.searchParams.get("m") ?? "";
  const status = (STAT as readonly string[]).includes(s) ? (s as (typeof STAT)[number]) : undefined;
  const method = (METH as readonly string[]).includes(m) ? (m as (typeof METH)[number]) : undefined;
  const [rows, courses] = await Promise.all([
    db.payment.findMany({
      where: { ...(status ? { status } : {}), ...(method ? { method } : {}) },
      orderBy: { createdAt: "desc" },
      include: { student: { select: { name: true, phone: true } } },
    }),
    db.course.findMany({ select: { id: true, name: true } }),
  ]);
  const cname = new Map(courses.map((c) => [c.id, L(c.name, locale)]));
  // Prefix cells that a spreadsheet would treat as a formula.
  const cell = (v: unknown) => {
    let x = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(x)) x = "'" + x;
    return '"' + x.replace(/"/g, '""') + '"';
  };
  const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
  const lines = [["number", "created", "paid", "student", "phone", "course", "months", "amount", "method", "status", "student_note", "admin_note"]].concat(
    rows
      .filter((p) => matchesQuery(q, p.student.name, p.student.phone, String(p.number)))
      .map((p) => [
        String(p.number), day(p.createdAt), day(p.paidAt), p.student.name, "+" + p.student.phone,
        p.courseId ? cname.get(p.courseId) ?? "" : "", String(p.months), String(p.amount), t(`m_${p.method}`), t(`ps_${p.status}`), p.note, p.adminNote,
      ]),
  );
  const body = "﻿" + lines.map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="payments-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

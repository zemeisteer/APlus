import { db } from "@/lib/db";
import { getAdmin } from "@/lib/auth";
import { can } from "@/lib/staff";
import { getT, isLocale, L } from "@/lib/i18n";
import { matchesQuery } from "@/lib/admin-stats";
import { dayRange } from "@/lib/dates";
import { formatOf, tableResponse } from "@/lib/table-io";

const STAT = ["PENDING", "REVIEW", "PAID", "REJECTED", "CANCELLED", "REFUNDED"] as const;
const METH = ["CARD", "CLICK", "PAYME", "CASH"] as const;

/** Payments as CSV or Excel for accounting; same filters as the payments page. */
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
  const range = dayRange(url.searchParams.get("from") ?? "", url.searchParams.get("to") ?? "");
  const status = (STAT as readonly string[]).includes(s) ? (s as (typeof STAT)[number]) : undefined;
  const method = (METH as readonly string[]).includes(m) ? (m as (typeof METH)[number]) : undefined;
  const [rows, courses] = await Promise.all([
    db.payment.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(method ? { method } : {}),
        ...(range ? { OR: [{ paidAt: range }, { paidAt: null, createdAt: range }] } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: { student: { select: { name: true, phone: true } } },
    }),
    db.course.findMany({ select: { id: true, name: true } }),
  ]);
  const cname = new Map(courses.map((c) => [c.id, L(c.name, locale)]));
  const day = (d: Date | null) => (d ? new Date(d.getTime() + 5 * 3600e3).toISOString().slice(0, 10) : "");
  const header = ["number", "created", "paid", "student", "phone", "course", "months", "amount", "method", "status", "student_note", "admin_note"];
  const body = rows
    .filter((p) => matchesQuery(q, p.student.name, p.student.phone, String(p.number)))
    .map((p) => [
      p.number, day(p.createdAt), day(p.paidAt), p.student.name, "+" + p.student.phone,
      p.courseId ? cname.get(p.courseId) ?? "" : "", p.months, p.amount, t(`m_${p.method}`), t(`ps_${p.status}`), p.note, p.adminNote,
    ]);
  return tableResponse("payments", header, body, formatOf(url.searchParams.get("format")), "Payments");
}

import { db } from "@/lib/db";
import { getAdmin } from "@/lib/auth";
import { can } from "@/lib/staff";
import { getT, isLocale, L } from "@/lib/i18n";
import { matchesQuery } from "@/lib/admin-stats";

export async function GET(req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const a = await getAdmin();
  if (!a) return new Response("Unauthorized", { status: 401 });
  if (!can(a, "applications")) return new Response("Forbidden", { status: 403 });
  const { locale: l } = await params;
  const locale = isLocale(l) ? l : "uz";
  const t = getT(locale);
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const s = url.searchParams.get("s");
  const status = s === "NEW" || s === "CONTACTED" || s === "ENROLLED" || s === "DECLINED" ? s : undefined;
  const apps = await db.application.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, include: { course: true } });
  // Prefix cells that a spreadsheet would treat as a formula.
  const cell = (v: unknown) => {
    let x = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(x)) x = "'" + x;
    return '"' + x.replace(/"/g, '""') + '"';
  };
  const lines = [["ref", "date", "name", "phone", "grade", "course", "time", "status", "note"]].concat(
    apps
      .filter((a) => matchesQuery(q, a.name, a.phone, a.ref))
      .map((a) => [
        a.ref, a.createdAt.toISOString().slice(0, 10), a.name, "+" + a.phone, t(a.grade as "g9"),
        a.course ? L(a.course.name, locale) : t("c_unsure"), t(a.time as "time_m"), a.status, a.note,
      ]),
  );
  const body = "﻿" + lines.map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="applications-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

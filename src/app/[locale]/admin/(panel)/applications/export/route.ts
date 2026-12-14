import { db } from "@/lib/db";
import { getAdmin } from "@/lib/auth";
import { can } from "@/lib/staff";
import { getT, isLocale, L } from "@/lib/i18n";
import { matchesQuery } from "@/lib/admin-stats";
import { formatOf, tableResponse } from "@/lib/table-io";

const STAT = ["NEW", "CONTACTED", "ENROLLED", "DECLINED"] as const;
const SRC = ["WEBSITE", "PHONE", "INSTAGRAM", "TELEGRAM", "WALK_IN", "OTHER"] as const;

/** Applications as CSV or Excel; same filters as the applications page. */
export async function GET(req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const a = await getAdmin();
  if (!a) return new Response("Unauthorized", { status: 401 });
  if (!can(a, "applications")) return new Response("Forbidden", { status: 403 });
  const { locale: l } = await params;
  const locale = isLocale(l) ? l : "uz";
  const t = getT(locale);
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const s = url.searchParams.get("s") ?? "";
  const src = url.searchParams.get("src") ?? "";
  const status = (STAT as readonly string[]).includes(s) ? (s as (typeof STAT)[number]) : undefined;
  const source = (SRC as readonly string[]).includes(src) ? (src as (typeof SRC)[number]) : undefined;
  const apps = await db.application.findMany({
    where: { ...(status ? { status } : {}), ...(source ? { source } : {}) },
    orderBy: { createdAt: "desc" },
    include: { course: true },
  });
  const header = ["ref", "date", "name", "phone", "grade", "course", "time", "source", "status", "note"];
  const body = apps
    .filter((x) => matchesQuery(q, x.name, x.phone, x.ref))
    .map((x) => [
      x.ref, new Date(x.createdAt.getTime() + 5 * 3600e3).toISOString().slice(0, 10), x.name, "+" + x.phone, t(x.grade as "g9"),
      x.course ? L(x.course.name, locale) : t("c_unsure"), t(x.time as "time_m"), t(`src_${x.source}`), t(`st_${x.status}`), x.note,
    ]);
  return tableResponse("applications", header, body, formatOf(url.searchParams.get("format")), "Applications");
}

import { db } from "@/lib/db";
import { getAdmin } from "@/lib/auth";
import { can, scopeGroupIds } from "@/lib/staff";
import { getT, isLocale } from "@/lib/i18n";
import { matchesQuery } from "@/lib/admin-stats";
import { formatOf, tableResponse } from "@/lib/table-io";

/** Students as CSV or Excel. Columns match the import, so the file can be edited and imported elsewhere. */
export async function GET(req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const a = await getAdmin();
  if (!a) return new Response("Unauthorized", { status: 401 });
  if (!can(a, "students")) return new Response("Forbidden", { status: 403 });
  const { locale: l } = await params;
  const locale = isLocale(l) ? l : "uz";
  const t = getT(locale);
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const g = url.searchParams.get("g") ?? "";
  const scope = await scopeGroupIds(a);
  const list = await db.student.findMany({
    where: {
      deletedAt: null,
      ...(scope === null ? {} : { groups: { some: { groupId: { in: scope } } } }),
      ...(g === "none" ? { groups: { none: {} } } : g ? { groups: { some: { groupId: g } } } : {}),
    },
    orderBy: { name: "asc" },
    include: { groups: { include: { group: { select: { id: true, name: true } } } } },
  });
  const header = ["name", "phone", "parent_phone", "school", "grade", "groups", "placement_score", "target_score", "notes", "created"];
  const body = list
    .map((s) => ({ s, groups: s.groups.filter((m) => scope === null || scope.includes(m.groupId)).map((m) => m.group.name).join(", ") }))
    .filter(({ s, groups }) => matchesQuery(q, s.name, s.phone, groups))
    .map(({ s, groups }) => [
      s.name, "+" + s.phone, s.parentPhone ? "+" + s.parentPhone : "", s.school, s.grade ? t(s.grade as "g9") : "", groups,
      s.placementScore ?? "", s.targetScore, s.notes, s.createdAt.toISOString().slice(0, 10),
    ]);
  return tableResponse("students", header, body, formatOf(url.searchParams.get("format")), "Students");
}

import { notFound } from "next/navigation";
import { db } from "./db";
import { getAdmin, requireAdmin } from "./auth";
import type { Locale } from "./i18n";

export type Staff = NonNullable<Awaited<ReturnType<typeof getAdmin>>>;

export const isAdminRole = (a: Pick<Staff, "role">) => a.role === "ADMIN";

/** Pages only the owner/administrators may open. Teachers get a 404. */
export async function requireAdminRole(locale: Locale) {
  const a = await requireAdmin(locale);
  if (!isAdminRole(a)) notFound();
  return a;
}

/** Group ids a staff member may see: null means every student (administrators). */
export async function scopeGroupIds(a: Staff): Promise<string[] | null> {
  if (isAdminRole(a)) return null;
  const gs = await db.group.findMany({ where: { teacherId: a.id }, select: { id: true } });
  return gs.map((g) => g.id);
}

export async function canSeeStudent(a: Staff, studentId: string): Promise<boolean> {
  const scope = await scopeGroupIds(a);
  if (scope === null) return true;
  const s = await db.student.findUnique({ where: { id: studentId }, select: { groupId: true } });
  return !!s?.groupId && scope.includes(s.groupId);
}

/** Records who did what. Never throws: a failed log must not break the action. */
export async function audit(a: Pick<Staff, "id">, action: string, target = "", detail = "") {
  try {
    await db.auditLog.create({ data: { adminId: a.id, action, target: target.slice(0, 200), detail: detail.slice(0, 500) } });
  } catch (e) {
    console.error("audit log failed", e);
  }
}

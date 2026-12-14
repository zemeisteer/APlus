import { notFound } from "next/navigation";
import { db } from "./db";
import { getAdmin, requireAdmin } from "./auth";
import type { Locale } from "./i18n";

export type Staff = NonNullable<Awaited<ReturnType<typeof getAdmin>>>;
export type Role = Staff["role"];

/** Admin panel areas. Every page and every server action checks one of these on the server. */
export const AREAS = [
  "overview", "activity", "applications", "payments", "students", "groups", "courses",
  "tests", "questions", "content", "staff", "audit", "settings", "account",
] as const;
export type Area = (typeof AREAS)[number];

/**
 * Who may open what.
 *   ADMIN    everything
 *   MANAGER  the office work: applications, students, payments, groups (plus overview and activity)
 *   TEACHER  their own groups and students, and the question bank
 */
export const ACCESS: Record<Role, readonly Area[]> = {
  ADMIN: AREAS,
  MANAGER: ["overview", "activity", "applications", "payments", "students", "groups", "account"],
  TEACHER: ["activity", "students", "groups", "questions", "account"],
};

export const ROLES: Role[] = ["ADMIN", "MANAGER", "TEACHER"];

export const can = (a: Pick<Staff, "role">, area: Area) => ACCESS[a.role]?.includes(area) ?? false;
export const isAdminRole = (a: Pick<Staff, "role">) => a.role === "ADMIN";
/** Administrators and managers work with every student; teachers only with their groups. */
export const isOffice = (a: Pick<Staff, "role">) => a.role === "ADMIN" || a.role === "MANAGER";
/** Where a staff member lands after signing in. */
export const homePath = (role: Role) => (can({ role }, "overview") ? "" : "/activity");

/** Pages only the owner/administrators may open. Others get a 404. */
export async function requireAdminRole(locale: Locale) {
  const a = await requireAdmin(locale);
  if (!isAdminRole(a)) notFound();
  return a;
}

/** A page of one admin area: signed-in staff whose role includes it, otherwise a 404. */
export async function requireArea(locale: Locale, area: Area) {
  const a = await requireAdmin(locale);
  if (!can(a, area)) notFound();
  return a;
}

/** Group ids a staff member may see: null means every student (administrators and managers). */
export async function scopeGroupIds(a: Staff): Promise<string[] | null> {
  if (isOffice(a)) return null;
  const gs = await db.group.findMany({ where: { teacherId: a.id }, select: { id: true } });
  return gs.map((g) => g.id);
}

export async function canSeeStudent(a: Staff, studentId: string): Promise<boolean> {
  const scope = await scopeGroupIds(a);
  if (scope === null) return true;
  if (!scope.length) return false;
  return (await db.studentGroup.count({ where: { studentId, groupId: { in: scope } } })) > 0;
}

/** Records who did what. Never throws: a failed log must not break the action. */
export async function audit(a: Pick<Staff, "id">, action: string, target = "", detail = "") {
  try {
    await db.auditLog.create({ data: { adminId: a.id, action, target: target.slice(0, 200), detail: detail.slice(0, 500) } });
  } catch (e) {
    console.error("audit log failed", e);
  }
}

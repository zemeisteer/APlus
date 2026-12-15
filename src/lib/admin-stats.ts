import { db } from "./db";
import { lastAgoFromKey, statusFromAgo, streakOf, sumRange, type ActStatus, type DayMap } from "./activity";
import { loadDayMaps, loadLastActive } from "./activity-db";

export type StudentRow = {
  id: string;
  name: string;
  phone: string;
  createdAt: Date;
  /** A student can be in several groups */
  groupIds: string[];
  groupName: string;
  map: DayMap;
  ago: number | null;
  status: ActStatus;
  streak: number;
  r30: { q: number; days: number };
  q7: number;
  trend: number | null;
  attempts: number;
  best: number | null;
};

/** All students, or only those in the given groups (a teacher's scope). */
export async function studentRows(scope: string[] | null = null): Promise<StudentRow[]> {
  const raw = await db.student.findMany({
    where: { deletedAt: null, ...(scope === null ? {} : { groups: { some: { groupId: { in: scope } } } }) },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, phone: true, createdAt: true, groups: { select: { groupId: true, group: { select: { name: true } } }, orderBy: { createdAt: "asc" } } },
  });
  const students = raw.map(({ groups, ...s }) => ({
    ...s,
    // A teacher sees only their own groups of a student.
    groupIds: groups.map((g) => g.groupId).filter((id) => scope === null || scope.includes(id)),
    groupName: groups.filter((g) => scope === null || scope.includes(g.groupId)).map((g) => g.group.name).join(", "),
  }));
  const [maps, last, attempts] = await Promise.all([
    loadDayMaps(null, 400),
    loadLastActive(),
    db.attempt.findMany({ where: { status: "SUBMITTED" }, orderBy: { submittedAt: "desc" }, select: { studentId: true, total: true } }),
  ]);
  const byStu = new Map<string, number[]>();
  for (const a of attempts) {
    const l = byStu.get(a.studentId) ?? [];
    l.push(a.total);
    byStu.set(a.studentId, l);
  }
  return students.map((s) => {
    const map = maps.get(s.id) ?? new Map();
    const ago = lastAgoFromKey(last.get(s.id));
    const at = byStu.get(s.id) ?? [];
    const r30 = sumRange(map, 30);
    return {
      ...s,
      map,
      ago,
      status: statusFromAgo(ago),
      streak: streakOf(map).cur,
      r30: { q: r30.q, days: r30.days },
      q7: sumRange(map, 7).q,
      trend: at.length >= 2 ? at[0] - at[1] : null,
      attempts: at.length,
      best: at.length ? Math.max(...at) : null,
    };
  });
}

/** Search helper: name contains the text, or phone contains the digits typed. */
export function matchesQuery(q: string, name: string, phone: string, extra = ""): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const d = s.replace(/\D/g, "");
  return name.toLowerCase().includes(s) || extra.toLowerCase().includes(s) || (d.length >= 3 && phone.includes(d));
}

import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./db";

/**
 * Public pages read the same few rows on every visit. They are cached on the server and refreshed
 * immediately when staff change them (see refreshPublic in the admin actions), and at the latest after
 * five minutes, so edits made outside the app (seed scripts, SQL) also show up.
 * Cached values pass through JSON: no Dates or binary data here.
 */
export const PUBLIC_TAG = "public";
const opts = { tags: [PUBLIC_TAG], revalidate: 300 };

export const publicCourses = unstable_cache(
  async () => (await db.course.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] })).map(({ createdAt: _c, ...c }) => c),
  ["public-courses"],
  opts,
);

export const publicTeachers = unstable_cache(
  async () => db.teacher.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
  ["public-teachers"],
  opts,
);

export const publicResults = unstable_cache(
  async (min: number) => db.showcaseResult.findMany({ where: { total: { gte: min } }, orderBy: { total: "desc" } }),
  ["public-results"],
  opts,
);

export const homeStats = unstable_cache(
  async () => {
    const [students, attempts, questions, warm] = await Promise.all([
      db.student.count({ where: { deletedAt: null } }),
      db.attempt.count({ where: { status: "SUBMITTED" } }),
      db.question.count({ where: { active: true, draft: false } }),
      db.question.findFirst({ where: { active: true, type: "MCQ", section: "MATH" }, orderBy: { createdAt: "asc" }, select: { id: true, section: true, stem: true, options: true } }),
    ]);
    return { students, attempts, questions, warm };
  },
  ["home-stats"],
  opts,
);

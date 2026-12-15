/** Teacher subjects and positions shown on the site and in the admin form. */
export const SUBJECTS = ["rw", "math", "english", "ielts", "essay"] as const;
export const POSITIONS = ["teacher", "assistant", "support"] as const;
export type Subject = (typeof SUBJECTS)[number];
export type Position = (typeof POSITIONS)[number];

export const pickSubjects = (v: unknown[]): Subject[] =>
  SUBJECTS.filter((s) => v.includes(s));
export const pickPosition = (v: unknown): Position =>
  (POSITIONS as readonly unknown[]).includes(v) ? (v as Position) : "teacher";

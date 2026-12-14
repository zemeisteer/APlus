import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requireArea } from "@/lib/staff";
import { resolveLocale } from "@/lib/locale";
import { L } from "@/lib/i18n";
import { QuestionForm } from "@/components/admin/QuestionForm";
import { aiEnabled } from "@/lib/ai";

export default async function QuestionEdit({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const { id } = await params;
  const q = id === "new" ? null : await db.question.findUnique({ where: { id } });
  if (id !== "new" && !q) notFound();
  const me = await requireArea(locale, "questions");
  // Only administrators edit test contents.
  const tests = can(me, "tests") ? await db.test.findMany({ where: { useAllQuestions: false }, orderBy: { sortOrder: "asc" } }) : [];
  const topics = (await db.question.findMany({ where: { topic: { not: "" } }, distinct: ["topic"], select: { topic: true }, orderBy: { topic: "asc" } })).map((x) => x.topic);
  return (
    <>
      <div className="ahead"><h2>{q ? t("edit_q") : t("add_q")}</h2></div>
      <QuestionForm
        locale={locale}
        ai={aiEnabled()}
        topics={topics}
        q={q ? { ...q, explanation: (q.explanation ?? {}) as Record<string, string> } : null}
        tests={tests.map((x) => ({ id: x.id, name: L(x.title, locale) }))}
      />
    </>
  );
}

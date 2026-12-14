import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { requireArea } from "@/lib/staff";
import { answerLabel } from "@/lib/scoring";
import { ArmButton, SavedNote } from "@/components/admin/controls";
import { setQuestionActive } from "@/actions/admin";

const SECS = ["all", "RW", "MATH", "archived"] as const;

export default async function Questions({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ saved?: string; s?: string; q?: string; imported?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  await requireArea(locale, "questions");
  const sp = await searchParams;
  const sec = (SECS as readonly string[]).includes(sp.s ?? "") ? sp.s! : "all";
  const q = (sp.q ?? "").trim();
  const rows = await db.question.findMany({
    where: {
      active: sec !== "archived",
      ...(sec === "RW" || sec === "MATH" ? { section: sec } : {}),
      ...(q ? { OR: [{ stem: { contains: q, mode: "insensitive" as const } }, { passage: { contains: q, mode: "insensitive" as const } }, { topic: { contains: q, mode: "insensitive" as const } }] } : {}),
    },
    orderBy: [{ section: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { tests: true } } },
  });
  return (
    <>
      <div className="ahead">
        <h2>{t("bank_h")}</h2>
        <div className="row">
          <Link className="btn sm ghost" href={`/${locale}/admin/questions/import`}>{t("imp_h")}</Link>
          <Link className="btn sm" href={`/${locale}/admin/questions/new`}>{t("add_q")}</Link>
        </div>
      </div>
      <SavedNote show={!!sp.saved} locale={locale} />
      {sp.imported && <p className="note ok" role="status">{t("imp_ok", sp.imported)}</p>}
      <div className="toolbar">
        {SECS.map((x) => (
          <Link key={x} className="fchip" aria-current={sec === x} href={`/${locale}/admin/questions?s=${x}${q ? `&q=${encodeURIComponent(q)}` : ""}`}>
            {x === "all" ? t("res_all") : x === "RW" ? "R&W" : x === "MATH" ? "Math" : t("archived")}
          </Link>
        ))}
        <form className="row" style={{ marginLeft: "auto" }}>
          <input type="hidden" name="s" value={sec} />
          <input type="search" name="q" placeholder={t("search")} defaultValue={q} aria-label={t("search")} />
        </form>
      </div>
      <div className="tbl-wrap">
        <table>
          <thead><tr><th>{t("col_sec")}</th><th>{t("q_type")}</th><th>{t("q_diff")}</th><th>{t("col_q")}</th><th>{t("col_ans")}</th><th className="num">{t("q_used")}</th><th /></tr></thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id}>
                <td>{x.section === "RW" ? "R&W" : "Math"}</td>
                <td>{x.type === "MCQ" ? "A–D" : "123"}</td>
                <td>{t(`d_${x.difficulty}`)}</td>
                <td style={{ maxWidth: 420 }}>
                  {x.topic && <span className="tag" style={{ marginRight: 6 }}>{x.topic}</span>}
                  {x.imageId && <span title={t("q_image")} style={{ marginRight: 6 }}>🖼</span>}
                  {x.stem.length > 110 ? x.stem.slice(0, 110) + "…" : x.stem}
                </td>
                <td className="mono">{answerLabel(x.type, x.answer)}</td>
                <td className="num">{x._count.tests}</td>
                <td>
                  <div className="row">
                    <Link className="btn sm ghost" href={`/${locale}/admin/questions/${x.id}`}>{t("edit")}</Link>
                    {x.active ? (
                      <ArmButton action={setQuestionActive.bind(null, x.id, false, locale)} label={t("archive")} locale={locale} />
                    ) : (
                      <ArmButton action={setQuestionActive.bind(null, x.id, true, locale)} label={t("restore")} locale={locale} />
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="empty">{t("empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

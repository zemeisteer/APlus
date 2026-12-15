import Link from "next/link";
import { db } from "@/lib/db";
import { resolveLocale } from "@/lib/locale";
import { isAdminRole, requireArea } from "@/lib/staff";
import { loadKeys } from "@/lib/keys";
import { answerLabel } from "@/lib/scoring";
import { aiEnabled } from "@/lib/ai";
import { ArmButton, SavedNote } from "@/components/admin/controls";
import { AutoSelect, LiveSearch } from "@/components/admin/AutoSelect";
import { PagerLinks } from "@/components/admin/PagerLinks";
import { pageHref, paginate } from "@/lib/paging";
import { AiQuestions } from "@/components/admin/AiQuestions";
import { approveQuestions, deleteDraft, setQuestionActive } from "@/actions/admin";
import type { Prisma } from "@/generated/prisma/client";

const SECS = ["all", "RW", "MATH", "drafts", "archived"] as const;
const DIFFS = ["EASY", "MEDIUM", "HARD"] as const;

export default async function Questions({
  params, searchParams,
}: { params: Promise<{ locale: string }>; searchParams: Promise<{ saved?: string; s?: string; q?: string; d?: string; tp?: string; imported?: string; page?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const me = await requireArea(locale, "questions");
  await loadKeys();
  const sp = await searchParams;
  const sec = (SECS as readonly string[]).includes(sp.s ?? "") ? sp.s! : "all";
  const q = (sp.q ?? "").trim();
  const diff = (DIFFS as readonly string[]).includes(sp.d ?? "") ? (sp.d as (typeof DIFFS)[number]) : null;
  const topic = (sp.tp ?? "").trim();
  const drafts = sec === "drafts";
  const where: Prisma.QuestionWhereInput = {
    ...(drafts ? { draft: true } : { draft: false, active: sec !== "archived" }),
    ...(sec === "RW" || sec === "MATH" ? { section: sec } : {}),
    ...(diff ? { difficulty: diff } : {}),
    ...(topic ? { topic: { equals: topic, mode: "insensitive" } } : {}),
    ...(q ? { OR: [{ stem: { contains: q, mode: "insensitive" } }, { passage: { contains: q, mode: "insensitive" } }, { topic: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [rows, topics, grid, nDrafts] = await Promise.all([
    db.question.findMany({ where, orderBy: drafts ? [{ createdAt: "desc" }] : [{ section: "asc" }, { createdAt: "asc" }], include: { _count: { select: { tests: true } } }, take: 2000 }),
    db.question.findMany({ where: { topic: { not: "" } }, distinct: ["topic"], select: { topic: true }, orderBy: { topic: "asc" } }),
    db.question.groupBy({ by: ["section", "difficulty"], where: { active: true, draft: false }, _count: { _all: true } }),
    db.question.count({ where: { draft: true } }),
  ]);
  const pg = paginate(rows, sp.page, 30);
  const cell = (s: string, d: string) => grid.find((g) => g.section === s && g.difficulty === d)?._count._all ?? 0;
  const keep = (extra: Record<string, string>) => {
    const u = new URLSearchParams({ s: sec, ...(q ? { q } : {}), ...(diff ? { d: diff } : {}), ...(topic ? { tp: topic } : {}), ...extra });
    return `/${locale}/admin/questions?${u}`;
  };
  return (
    <>
      <div className="ahead">
        <h2>{t("bank_h")}</h2>
        <div className="row">
          <Link className="btn sm ghost" href={`/${locale}/admin/questions/import`}>{t("imp_h")}</Link>
          <AiQuestions locale={locale} enabled={aiEnabled()} topics={topics.map((x) => x.topic)} canSetup={isAdminRole(me)} />
          {aiEnabled() && <AiQuestions locale={locale} enabled start="pdf" label={t("q_import")} topics={topics.map((x) => x.topic)} />}
          <Link className="btn sm" href={`/${locale}/admin/questions/new`}>{t("add_q")}</Link>
        </div>
      </div>
      <SavedNote show={!!sp.saved} locale={locale} />
      {sp.imported && <p className="note ok" role="status">{t("imp_ok", sp.imported)}</p>}

      <section className="bank-grid" aria-label={t("q_bank_h")}>
        <b>{t("q_bank_h")}</b>
        <table className="pool-t">
          <thead><tr><th /><th className="num">{t("d_EASY")}</th><th className="num">{t("d_MEDIUM")}</th><th className="num">{t("d_HARD")}</th></tr></thead>
          <tbody>
            {(["RW", "MATH"] as const).map((s) => (
              <tr key={s}>
                <th>{s === "RW" ? "R&W" : "Math"}</th>
                {DIFFS.map((d) => (
                  <td className="num" key={d}><Link href={`/${locale}/admin/questions?s=${s}&d=${d}`}>{cell(s, d)}</Link></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {nDrafts > 0 && <Link className="chip warn" href={`/${locale}/admin/questions?s=drafts`}>{t("q_drafts_n", nDrafts)}</Link>}
      </section>

      <div className="toolbar">
        {SECS.map((x) => (
          <Link key={x} className="fchip" aria-current={sec === x} href={keep({ s: x })}>
            {x === "all" ? t("res_all") : x === "RW" ? "R&W" : x === "MATH" ? "Math" : x === "drafts" ? `${t("q_drafts")}${nDrafts ? ` (${nDrafts})` : ""}` : t("archived")}
          </Link>
        ))}
        <form className="row wrap" style={{ marginLeft: "auto" }}>
          <input type="hidden" name="s" value={sec} />
          <AutoSelect name="d" className="sel-s" defaultValue={diff ?? ""} aria-label={t("q_diff")}>
            <option value="">{t("q_filter_diff")}</option>
            {DIFFS.map((d) => <option key={d} value={d}>{t(`d_${d}`)}</option>)}
          </AutoSelect>
          <AutoSelect name="tp" className="sel-s" defaultValue={topic} aria-label={t("q_topic")}>
            <option value="">{t("q_filter_topic")}</option>
            {topics.map((x) => <option key={x.topic} value={x.topic}>{x.topic}</option>)}
          </AutoSelect>
          <LiveSearch name="q" placeholder={t("search")} defaultValue={q} aria-label={t("search")} />
        </form>
      </div>

      {drafts && rows.length > 0 && (
        <div className="note row wrap" style={{ marginBottom: 14, justifyContent: "space-between" }}>
          <span>{t("ai_lead")}</span>
          <ArmButton
            action={approveQuestions.bind(null, rows.map((x) => x.id), locale)}
            label={`${t("q_approve_all")} (${rows.length})`}
            locale={locale}
            cls="btn sm accent"
            danger={false}
            confirm={`${t("q_approve_all")} (${rows.length})?`}
            done={t("q_approved")}
          />
        </div>
      )}

      <table className="rt">
        <thead><tr><th>{t("col_sec")}</th><th>{t("q_diff")}</th><th>{t("q_topic")}</th><th>{t("col_q")}</th><th>{t("col_ans")}</th>{!drafts && <th className="num">{t("q_used")}</th>}<th /></tr></thead>
        <tbody>
          {pg.rows.map((x) => (
            <tr key={x.id}>
              <td data-l={t("col_sec")} style={{ whiteSpace: "nowrap" }}>{x.section === "RW" ? "R&W" : "Math"} · {x.type === "MCQ" ? "A–D" : "123"}</td>
              <td data-l={t("q_diff")}><span className={`chip d-${x.difficulty.toLowerCase()}`}>{t(`d_${x.difficulty}`)}</span></td>
              <td data-l={t("q_topic")}>{x.topic || "—"}</td>
              <td className="rt-main" style={{ maxWidth: 440 }}>
                {x.draft && <span className="chip warn" style={{ marginRight: 6 }}>{x.origin === "pdf" ? t("q_origin_pdf") : t("q_origin_ai")}</span>}
                {x.imageId && <span title={t("q_image")} style={{ marginRight: 6 }}>🖼</span>}
                {x.stem.length > 110 ? x.stem.slice(0, 110) + "…" : x.stem}
              </td>
              <td className="mono" data-l={t("col_ans")}>{answerLabel(x.type, x.answer)}</td>
              {!drafts && <td className="num" data-l={t("q_used")}>{x._count.tests}</td>}
              <td className="rt-act">
                <div className="row">
                  <Link className="btn sm ghost" href={`/${locale}/admin/questions/${x.id}`}>{t("edit")}</Link>
                  {x.draft ? (
                    <>
                      <ArmButton action={approveQuestions.bind(null, [x.id], locale)} label={t("q_approve")} locale={locale} cls="btn sm" danger={false} done={t("q_approved")} />
                      <ArmButton action={deleteDraft.bind(null, x.id, locale)} label={t("del")} locale={locale} confirm={`${t("del")}?`} />
                    </>
                  ) : x.active ? (
                    <ArmButton action={setQuestionActive.bind(null, x.id, false, locale)} label={t("archive")} locale={locale} />
                  ) : (
                    <ArmButton action={setQuestionActive.bind(null, x.id, true, locale)} label={t("restore")} locale={locale} danger={false} />
                  )}
                </div>
              </td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={7} className="empty">{t("empty")}</td></tr>}
        </tbody>
      </table>
      <PagerLinks {...pg} locale={locale} href={(n) => pageHref(`/${locale}/admin/questions`, sp, n)} />
    </>
  );
}

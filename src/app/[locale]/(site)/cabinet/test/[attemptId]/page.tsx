import { QImage, Rich } from "@/components/Rich";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStudent } from "@/lib/auth";
import { resolveLocale } from "@/lib/locale";
import { fdate, getT, isLocale, L, mmss } from "@/lib/i18n";
import { answerLabel, hasAnswer, isCorrect } from "@/lib/scoring";
import { modulesOf, openIds, syncAttempt } from "@/lib/tests";
import { TestRunner } from "@/components/student/TestRunner";
import { startTest } from "@/actions/test";
import { key } from "@/lib/keys";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "uz")("r_h") };
}

export default async function TestPage({ params, searchParams }: { params: Promise<{ locale: string; attemptId: string }>; searchParams: Promise<{ timeup?: string }> }) {
  const { locale, t } = await resolveLocale(params);
  const { attemptId } = await params;
  const s = await requireStudent(locale);
  let a = await db.attempt.findUnique({ where: { id: attemptId }, include: { test: true } });
  if (!a || a.studentId !== s.id) notFound();
  if (a.status === "IN_PROGRESS") {
    await syncAttempt(a.id);
    a = await db.attempt.findUnique({ where: { id: attemptId }, include: { test: true } });
    if (!a) notFound();
  }
  const modules = modulesOf(a);
  const qs = await db.question.findMany({ where: { id: { in: a.questionIds } } });
  const byId = new Map(qs.map((q) => [q.id, q]));
  const answers = (a.answers ?? {}) as Record<string, string>;

  if (a.status === "IN_PROGRESS") {
    // Correct answers and explanations never leave the server while the test is open.
    const cur = modules[a.stage];
    const questions = openIds(a).map((id) => byId.get(id)).filter((q) => !!q).map((q) => ({
      id: q.id, section: q.section, type: q.type, passage: q.passage, stem: q.stem, options: q.options, imageId: q.imageId,
    }));
    return (
      <TestRunner
        key={`${a.id}-${a.stage}`}
        locale={locale}
        module={cur ? { section: cur.section, n: cur.n, of: modules.filter((m) => m.section === cur.section).length, last: a.stage === modules.length - 1, step: a.stage + 1, steps: modules.length } : null}
        attemptId={a.id}
        testName={L(a.test.title, locale)}
        questions={questions}
        endsAt={a.endsAt.getTime()}
        serverNow={Date.now()}
        initialAnswers={answers}
        initialFlags={a.flags}
        calcKey={key("DESMOS_API_KEY") || undefined}
      />
    );
  }

  const pct = (v: number) => (((v - 200) / 600) * 100).toFixed(0);
  const timeup = (await searchParams).timeup === "1";
  return (
    <div className="wrap">
      <div className="page-head">
        <div className="eyebrow">{L(a.test.title, locale)} · {fdate(a.submittedAt ?? a.startedAt, locale)}</div>
        <h2 style={{ marginTop: 8 }}>{t("r_h")}</h2>
      </div>
      {timeup && <div className="note" style={{ marginTop: 14 }}>{t("time_up")}</div>}
      <div className="res-top">
        <div className="panel">
          <div className="eyebrow">{t("r_est")}</div>
          <div className="score-big">{a.total}</div>
          <p className="muted" style={{ marginTop: 8 }}>{t("r_scale")}</p>
        </div>
        <div className="panel secs">
          <div className="hb">
            <div><span>{t("sec_rw")}</span><span className="mono">{a.rwScore || "–"}</span></div>
            <div className="track"><i style={{ width: `${a.rwScore ? pct(a.rwScore) : 0}%` }} /></div>
          </div>
          <div className="hb">
            <div><span>{t("sec_math")}</span><span className="mono">{a.mathScore || "–"}</span></div>
            <div className="track"><i className="y" style={{ width: `${a.mathScore ? pct(a.mathScore) : 0}%` }} /></div>
          </div>
          <div className="row" style={{ gap: 20, fontSize: 14 }}>
            <span><b>{t("r_correct", a.rwCorrect + a.mathCorrect, a.rwCount + a.mathCount)}</b></span>
            <span className="muted">{t("r_time")}: {mmss(a.timeSec)}</span>
          </div>
        </div>
      </div>
      <div className="row" style={{ marginBottom: 26 }}>
        <Link className="btn" href={`/${locale}/cabinet`}>{t("r_back")}</Link>
        {a.test.published && (
          <form action={startTest}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="testId" value={a.testId} />
            <button className="btn ghost">{t("r_retake")}</button>
          </form>
        )}
      </div>
      {modules.length > 0 && (
        <section className="panel" style={{ marginBottom: 26 }}>
          <h3>{t("mod_h")}</h3>
          <div className="tbl-wrap">
            <table className="tight">
              <thead><tr><th>{t("mod_col")}</th><th className="num">{t("q_count")}</th><th className="num">{t("mod_correct")}</th><th>{t("mod_level")}</th></tr></thead>
              <tbody>
                {modules.filter((m) => m.to > m.from).map((m, i) => {
                  const ids = a.questionIds.slice(m.from, m.to);
                  const c = ids.filter((id) => { const q = byId.get(id); return q && isCorrect(q, answers[id]); }).length;
                  return (
                    <tr key={i}>
                      <td>{m.section === "RW" ? t("sec_rw") : t("sec_math")} · {t("mod_label", m.n, 2)}</td>
                      <td className="num">{ids.length}</td>
                      <td className="num mono">{c}</td>
                      <td>{m.n === 1 ? t("mod_mixed") : m.route === "hard" ? t("mod_hard") : t("mod_easy")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>{t("mod_explain")}</p>
        </section>
      )}
      <h3 style={{ font: "700 20px var(--display)", letterSpacing: "-.02em", marginBottom: 14 }}>{t("r_review")}</h3>
      <div className="stack" style={{ marginBottom: 70 }}>
        {a.questionIds.map((id, i) => {
          const q = byId.get(id);
          if (!q) return <article key={id} className="rv sk"><p className="muted">{t("r_removed")}</p></article>;
          const ua = answers[id];
          const sk = !hasAnswer(ua);
          const ok = isCorrect(q, ua);
          const yours = sk ? t("r_skip") : q.type === "MCQ" ? `${"ABCD"[Number(ua)]}. ${q.options[Number(ua)] ?? ""}` : ua;
          const right = q.type === "MCQ" ? `${answerLabel(q.type, q.answer)}. ${q.options[Number(q.answer)] ?? ""}` : q.answer;
          return (
            <article key={id} className={`rv ${sk ? "sk" : ok ? "ok" : "no"}`}>
              <h4>
                <span>{i + 1} · {q.section === "RW" ? t("sec_rw") : t("sec_math")}</span>
                <span>{ok ? "✓" : sk ? "–" : "✕"}</span>
              </h4>
              {q.passage && <p className="passage"><Rich text={q.passage} /></p>}
              <QImage id={q.imageId} />
              <p className="stem" style={{ fontSize: 17, margin: 0 }}><Rich text={q.stem} /></p>
              <div className="ans-line">
                <span><b>{t("r_yours")}:</b> <Rich text={yours} /></span>
                <span><b>{t("r_right")}:</b> <Rich text={right} /></span>
              </div>
              <p className="ex"><Rich text={L(q.explanation, locale)} /></p>
            </article>
          );
        })}
      </div>
    </div>
  );
}

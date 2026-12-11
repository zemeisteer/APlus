"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { QImage, Rich } from "@/components/Rich";
import { Calculator } from "./Calculator";
import { getT, type Locale } from "@/lib/i18n";
import { DAILY_GOAL } from "@/lib/activity";
import { answerPractice, nextPractice, type PracticeFeedback, type PracticeQ } from "@/actions/practice";

type Sec = "all" | "RW" | "MATH";

export function Practice({ locale, initialToday, calcKey }: { locale: Locale; initialToday: number; calcKey?: string }) {
  const t = getT(locale);
  const [sec, setSec] = useState<Sec>("all");
  const [q, setQ] = useState<PracticeQ | null | undefined>(undefined);
  const [sel, setSel] = useState<string | null>(null);
  const [num, setNum] = useState("");
  const [fb, setFb] = useState<PracticeFeedback | null>(null);
  const [today, setToday] = useState(initialToday);
  const [pending, start] = useTransition();
  const seen = useRef<string[]>([]);
  const t0 = useRef(Date.now());
  const [calcOpen, setCalcOpen] = useState(false);

  const load = useCallback((s: Sec) => {
    start(async () => {
      const nq = await nextPractice(s, seen.current);
      setQ(nq);
      setSel(null);
      setNum("");
      setFb(null);
      t0.current = Date.now();
    });
  }, []);

  useEffect(() => { load("all"); }, [load]);

  const submit = (ans: string) => {
    if (!q || fb || !ans.trim()) return;
    setSel(ans);
    start(async () => {
      const r = await answerPractice(q.id, ans, (Date.now() - t0.current) / 1000, locale);
      if (r) {
        setFb(r);
        setToday(r.today);
        seen.current.push(q.id);
      }
    });
  };

  const goalPct = Math.min(100, Math.round((today / DAILY_GOAL) * 100));
  const right = fb && q?.type === "MCQ" ? "ABCD".indexOf(fb.answer) : -1;
  return (
    <>
      <div className="filters">
        {([["all", "pr_all"], ["RW", "sec_rw"], ["MATH", "sec_math"]] as const).map(([v, k]) => (
          <button key={v} className="fchip" aria-pressed={sec === v} onClick={() => { setSec(v); load(v); }}>{t(k)}</button>
        ))}
      </div>
      {q === null ? (
        <div className="empty" style={{ marginBottom: 70 }}>{t("pr_empty")}</div>
      ) : (
        <div className="split" style={{ marginTop: 0 }}>
          <div className="sheet" aria-busy={pending}>
            {q && (
              <>
                <div className="q-head">
                  <span>{q.section === "RW" ? t("sec_rw") : t("sec_math")}</span>
                  {q.section === "MATH" && calcKey && (
                    <button type="button" className="btn sm ghost" onClick={() => setCalcOpen((o) => !o)} aria-pressed={calcOpen}>{t("calc_btn")}</button>
                  )}
                  <span>{t("pr_today", today)}</span>
                </div>
                {q.passage && <p className="passage"><Rich text={q.passage} /></p>}
                <QImage id={q.imageId} />
                <p className="stem"><Rich text={q.stem} /></p>
                {q.type === "MCQ" ? (
                  <div className="opts" role="radiogroup">
                    {q.options.map((o, i) => (
                      <button
                        key={i}
                        className={`opt ${fb ? (i === right ? "good" : String(i) === sel ? "bad" : "") : ""}`}
                        role="radio"
                        aria-checked={sel === String(i)}
                        disabled={!!fb || pending}
                        onClick={() => submit(String(i))}
                      >
                        <span className="b">{"ABCD"[i]}</span>
                        <span><Rich text={o} /></span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="field">
                      <label htmlFor="pr-num">{t("num_ph")}</label>
                      <input
                        id="pr-num"
                        className="numin"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={num}
                        disabled={!!fb}
                        onChange={(e) => setNum(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") submit(num); }}
                      />
                      <span className="muted" style={{ fontSize: 13 }}>{t("num_hint")}</span>
                    </div>
                    {!fb && <button className="btn" style={{ marginTop: 12 }} disabled={pending || !num.trim()} onClick={() => submit(num)}>{t("pr_check")}</button>}
                  </>
                )}
                {fb && (
                  <div className="hq-foot">
                    <p className="ex"><b>{fb.correct ? t("hq_right") : t("hq_wrong", fb.answer)}</b> <Rich text={fb.explanation} /></p>
                    <button className="btn accent" disabled={pending} onClick={() => load(sec)}>{t("pr_next")}</button>
                  </div>
                )}
              </>
            )}
          </div>
          <aside className="panel">
            <h3>{t("goal_h")}</h3>
            <div className="track"><i className="y" style={{ width: `${goalPct}%` }} /></div>
            <p className="muted" style={{ marginTop: 8, fontSize: 14 }}>{today >= DAILY_GOAL ? t("goal_done") : t("goal_txt", today, DAILY_GOAL)}</p>
          </aside>
        </div>
      )}
      {calcKey && <Calculator apiKey={calcKey} locale={locale} open={calcOpen && q?.section === "MATH"} onClose={() => setCalcOpen(false)} />}
    </>
  );
}

"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QImage, Rich } from "@/components/Rich";
import { getT, mmss, type Locale } from "@/lib/i18n";
import { hasAnswer } from "@/lib/scoring";
import { saveProgress, submitAttempt } from "@/actions/test";
import { ReferenceSheet } from "./ReferenceSheet";
import { Calculator } from "./Calculator";

type Q = { id: string; section: "RW" | "MATH"; type: "MCQ" | "NUM"; passage: string; stem: string; options: string[]; imageId: string | null };

type ModInfo = { section: "RW" | "MATH"; n: number; of: number; last: boolean; step: number; steps: number };

export function TestRunner(props: {
  locale: Locale;
  module: ModInfo | null;
  attemptId: string;
  testName: string;
  questions: Q[];
  endsAt: number;
  serverNow: number;
  initialAnswers: Record<string, string>;
  initialFlags: string[];
  /** Desmos browser key; the calculator button is hidden without it. */
  calcKey?: string;
}) {
  const { locale, attemptId, questions } = props;
  const t = getT(locale);
  const router = useRouter();
  const skew = useRef(props.serverNow - Date.now());
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>(props.initialAnswers);
  const [flags, setFlags] = useState<string[]>(props.initialFlags);
  const [left, setLeft] = useState(() => Math.max(0, Math.round((props.endsAt - props.serverNow) / 1000)));
  const [confirm, setConfirm] = useState(false);
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "fail">("idle");
  const [busy, setBusy] = useState(false);
  const [refOpen, setRefOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const hasMath = questions.some((x) => x.section === "MATH");
  const mod = props.module;
  const moreModules = !!mod && !mod.last;
  const dirty = useRef(false);
  const latest = useRef({ answers, flags });
  latest.current = { answers, flags };
  const done = useRef(false);

  const finish = useCallback(async (auto: boolean) => {
    if (done.current) return;
    done.current = true;
    setBusy(true);
    const r = await submitAttempt(attemptId, latest.current.answers, latest.current.flags).catch(() => null);
    if (r && !r.done) {
      // The next module has started: reload the page to get its questions.
      router.refresh();
      return;
    }
    router.replace(`/${locale}/cabinet/test/${attemptId}${auto ? "?timeup=1" : ""}`);
    router.refresh();
  }, [attemptId, locale, router]);

  // Start each module at the top (a redirect can keep the previous page's scroll position).
  useEffect(() => { window.scrollTo(0, 0); }, []);

  // Timer, synced to the server clock.
  useEffect(() => {
    const id = setInterval(() => {
      const l = Math.max(0, Math.round((props.endsAt - (Date.now() + skew.current)) / 1000));
      setLeft(l);
      if (l <= 0) finish(true);
    }, 1000);
    return () => clearInterval(id);
  }, [props.endsAt, finish]);

  // Autosave, debounced.
  useEffect(() => {
    if (!dirty.current) return;
    const id = setTimeout(async () => {
      dirty.current = false;
      setSave("saving");
      const r = await saveProgress(attemptId, latest.current.answers, latest.current.flags).catch(() => null);
      if (r && "closed" in r && r.closed) return finish(true);
      setSave(r?.ok ? "saved" : "fail");
      if (!r?.ok) dirty.current = true;
    }, 700);
    return () => clearTimeout(id);
  }, [answers, flags, attemptId, finish]);

  const q = questions[idx];
  const n = questions.length;
  const setAns = (v: string) => {
    dirty.current = true;
    setAnswers((a) => {
      const b = { ...a };
      if (v.trim() === "") delete b[q.id];
      else b[q.id] = v;
      return b;
    });
  };
  const go = (i: number) => {
    setIdx(Math.max(0, Math.min(n - 1, i)));
    window.scrollTo(0, 0);
  };
  const flagged = flags.includes(q.id);

  // Keyboard: arrows to move, A–D or 1–4 to answer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirm || refOpen) { if (e.key === "Escape") { setConfirm(false); setRefOpen(false); } return; }
      const tg = (e.target as HTMLElement).tagName;
      if (tg === "INPUT" || tg === "TEXTAREA" || tg === "SELECT") return;
      if (e.key === "ArrowRight") go(idx + 1);
      else if (e.key === "ArrowLeft") go(idx - 1);
      else if (q.type === "MCQ") {
        const i = "abcd1234".indexOf(e.key.toLowerCase());
        if (i >= 0) setAns(String(i % 4));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const unanswered = questions.filter((x) => !hasAnswer(answers[x.id])).length;
  return (
    <div className="wrap run-wrap">
      <div className="runbar">
        <div>
          <div className="eyebrow">{props.testName}{mod && <> · {t("mod_step", mod.step, mod.steps)}</>}</div>
          <b>{q.section === "RW" ? t("sec_rw") : t("sec_math")}{mod && mod.of > 1 && <> · {t("mod_label", mod.n, mod.of)}</>}</b>
        </div>
        <span className="spacer" />
        <span className={`savestate${save === "fail" ? " bad" : ""}`} aria-live="polite">
          {save === "saving" ? t("saving") : save === "saved" ? t("saved_auto") : save === "fail" ? t("save_fail") : ""}
        </span>
        {q.section === "MATH" && props.calcKey && <button className="btn sm ghost" onClick={() => setCalcOpen((o) => !o)} aria-pressed={calcOpen}>{t("calc_btn")}</button>}
        {q.section === "MATH" && <button className="btn sm ghost" onClick={() => setRefOpen(true)}>{t("ref_btn")}</button>}
        <div className={`timer${left <= 60 ? " low" : ""}`} role="timer">{mmss(left)}</div>
        <button className="btn sm" onClick={() => setConfirm(true)} disabled={busy}>{moreModules ? t("mod_next") : t("finish")}</button>
      </div>
      <div className="run">
        <div className="qcard">
          <div className="qnum">
            <span className="mono">{t("q_of", idx + 1, n)}</span>
            <button
              className="flag"
              aria-pressed={flagged}
              onClick={() => { dirty.current = true; setFlags((f) => (flagged ? f.filter((x) => x !== q.id) : [...f, q.id])); }}
            >
              {flagged ? t("unflag") : t("flag")}
            </button>
          </div>
          {q.passage && <p className="passage"><Rich text={q.passage} /></p>}
          <QImage id={q.imageId} />
          <p className="stem"><Rich text={q.stem} /></p>
          {q.type === "MCQ" ? (
            <div className="opts" role="radiogroup">
              {q.options.map((o, i) => (
                <button key={i} className="opt" role="radio" aria-checked={answers[q.id] === String(i)} onClick={() => setAns(String(i))}>
                  <span className="b">{"ABCD"[i]}</span>
                  <span><Rich text={o} /></span>
                </button>
              ))}
            </div>
          ) : (
            <div className="field">
              <label htmlFor="num-ans">{t("num_ph")}</label>
              <input id="num-ans" key={q.id} className="numin" type="text" inputMode="decimal" autoComplete="off" maxLength={32} defaultValue={answers[q.id] ?? ""} onChange={(e) => setAns(e.target.value)} />
              <span className="muted" style={{ fontSize: 13 }}>{t("num_hint")}</span>
            </div>
          )}
          <div className="qnav">
            <button className="btn ghost" onClick={() => go(idx - 1)} disabled={idx === 0}>{t("prev")}</button>
            {idx === n - 1 ? (
              <button className="btn accent" onClick={() => setConfirm(true)} disabled={busy}>{moreModules ? t("mod_next") : t("finish")}</button>
            ) : (
              <button className="btn" onClick={() => go(idx + 1)}>{t("next")}</button>
            )}
          </div>
        </div>
        <aside className="panel mapbox">
          <h3 style={{ marginBottom: 0 }}>{t("map_h")}</h3>
          <div className="nav-grid">
            {questions.map((x, i) => (
              <button
                key={x.id}
                className={`${hasAnswer(answers[x.id]) ? "a " : ""}${i === idx ? "c " : ""}${flags.includes(x.id) ? "f" : ""}`}
                onClick={() => go(i)}
                aria-label={String(i + 1)}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <div className="legend">
            <span><i className="a" />{t("lg_ans")}</span>
            <span><i className="f" />{t("lg_flag")}</span>
          </div>
        </aside>
      </div>
      {hasMath && props.calcKey && <Calculator apiKey={props.calcKey} locale={locale} open={calcOpen && q.section === "MATH"} onClose={() => setCalcOpen(false)} />}
      {refOpen && <ReferenceSheet locale={locale} onClose={() => setRefOpen(false)} />}
      {confirm && (
        <div className="modal-bg" onClick={(e) => { if (e.target === e.currentTarget) setConfirm(false); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="sub-h">
            <h3 id="sub-h">{moreModules ? t("mod_next_h") : t("sub_h")}</h3>
            <p className="muted">{unanswered ? t("sub_un", unanswered) : t("sub_all")}</p>
            {moreModules && <p className="muted">{t("mod_next_txt")}</p>}
            <div className="row end">
              <button className="btn ghost" onClick={() => setConfirm(false)} autoFocus>{t("cancel")}</button>
              <button className="btn accent" onClick={() => finish(false)} disabled={busy}>{moreModules ? t("mod_next") : t("submit_now")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

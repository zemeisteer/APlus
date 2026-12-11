"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { QImage, Rich } from "@/components/Rich";
import { getT, type Locale } from "@/lib/i18n";
import { checkWarmup, type WarmupResult } from "@/actions/public";

export function Warmup({ q, locale }: { q: { id: string; section: string; stem: string; options: string[] }; locale: Locale }) {
  const t = getT(locale);
  const [sel, setSel] = useState<number | null>(null);
  const [res, setRes] = useState<WarmupResult>(null);
  const [pending, start] = useTransition();
  const done = res !== null;
  const right = res ? "ABCD".indexOf(res.answer) : -1;
  return (
    <div className="sheet">
      <div className="q-head">
        <span>{t("hq_label")}</span>
        <span>SAT · {q.section === "MATH" ? "MATH" : "R&W"}</span>
      </div>
      <p className="stem"><Rich text={q.stem} /></p>
      <div className="opts" role="radiogroup">
        {q.options.map((o, i) => (
          <button
            key={i}
            className={`opt ${done ? (i === right ? "good" : i === sel ? "bad" : "") : ""}`}
            role="radio"
            aria-checked={sel === i}
            disabled={done || pending}
            onClick={() => {
              setSel(i);
              start(async () => setRes(await checkWarmup(q.id, i, locale)));
            }}
          >
            <span className="b">{"ABCD"[i]}</span>
            <span><Rich text={o} /></span>
          </button>
        ))}
      </div>
      <div className="hq-foot">
        {res ? (
          <>
            <p className="ex">
              <b>{res.correct ? t("hq_right") : t("hq_wrong", res.answer)}</b> <Rich text={res.explanation} />
            </p>
            <Link className="btn sm" href={`/${locale}/cabinet`}>{t("hq_more")}</Link>
          </>
        ) : (
          <span className="muted">{t("hq_pick")}</span>
        )}
      </div>
    </div>
  );
}

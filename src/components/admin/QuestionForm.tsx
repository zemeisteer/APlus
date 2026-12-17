"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { noReset } from "@/components/noReset";
import { getT, type Locale } from "@/lib/i18n";
import { LangFields } from "./LangFields";
import { saveQuestion, type FormState } from "@/actions/admin";
import { QImage } from "@/components/Rich";

type Q = {
  id: string; section: "RW" | "MATH"; type: "MCQ" | "NUM"; difficulty: "EASY" | "MEDIUM" | "HARD"; topic: string;
  passage: string; stem: string; options: string[]; answer: string; explanation: Record<string, string>; imageId: string | null;
  draft?: boolean; origin?: string;
};

export function QuestionForm({ locale, q, tests, ai = false, topics = [] }: { locale: Locale; q: Q | null; tests: { id: string; name: string }[]; ai?: boolean; topics?: string[] }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<FormState, FormData>(saveQuestion, {});
  const [type, setType] = useState<"MCQ" | "NUM">(q?.type ?? "MCQ");
  const [preview, setPreview] = useState<string | null>(null);
  return (
    <form method="post" className="panel" onSubmit={noReset(action)} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={q?.id ?? ""} />
      {q?.draft && (
        <>
          <input type="hidden" name="back" value="drafts" />
          <div className="note" style={{ marginBottom: 16 }}>
            <span className="chip warn">{t("q_draft")}{q.origin ? ` · ${q.origin === "pdf" ? t("q_origin_pdf") : t("q_origin_ai")}` : ""}</span> {t("q_draft_note")}
          </div>
        </>
      )}
      <div className="form-grid qf">
        <div className="field">
          <span className="lbl" id="q-sec-l">{t("q_sec")}</span>
          <div className="seg-pick" role="radiogroup" aria-labelledby="q-sec-l">
            {(["RW", "MATH"] as const).map((v) => (
              <label key={v}><input type="radio" name="section" value={v} defaultChecked={(q?.section ?? "RW") === v} />{v === "RW" ? "Reading & Writing" : "Math"}</label>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="lbl" id="q-diff-l">{t("q_diff")}</span>
          <div className="seg-pick" role="radiogroup" aria-labelledby="q-diff-l">
            {(["EASY", "MEDIUM", "HARD"] as const).map((d) => (
              <label key={d}><input type="radio" name="difficulty" value={d} defaultChecked={(q?.difficulty ?? "MEDIUM") === d} />{t(`d_${d}`)}</label>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="lbl" id="q-type-l">{t("q_type")}</span>
          <div className="seg-pick" role="radiogroup" aria-labelledby="q-type-l">
            {(["MCQ", "NUM"] as const).map((v) => (
              <label key={v}><input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} />{t(v === "MCQ" ? "q_mcq" : "q_num")}</label>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="q-topic">{t("q_topic")} *</label>
          <input id="q-topic" name="topic" type="text" maxLength={80} required list="q-topics" defaultValue={q?.topic ?? ""} placeholder="Algebra, Transitions…" />
          <datalist id="q-topics">{topics.map((x) => <option key={x} value={x} />)}</datalist>
        </div>
        <details className="field full qf-more" open={!!q?.passage}>
          <summary>{t("q_more_passage")}</summary>
          <textarea id="q-pass" name="passage" aria-label={t("q_passage")} defaultValue={q?.passage ?? ""} />
        </details>
        <div className="field full">
          <label htmlFor="q-stem">{t("q_stem")} *</label>
          <textarea id="q-stem" name="stem" defaultValue={q?.stem ?? ""} required rows={3} />
          <span className="hint">{t("q_math_hint")}</span>
        </div>
        {type === "MCQ" ? (
          <fieldset className="field full qf-opts">
            <legend className="lbl">{t("q_correct_pick")}</legend>
            {[0, 1, 2, 3].map((i) => (
              <label className="qf-opt" key={i}>
                <input type="radio" name="correct" value={i} defaultChecked={(q?.type === "MCQ" ? q.answer : "0") === String(i)} aria-label={`${t("q_correct")}: ${"ABCD"[i]}`} />
                <b>{"ABCD"[i]}</b>
                <input id={`q-o${i}`} name={`o${i}`} type="text" defaultValue={q?.options[i] ?? ""} aria-label={t("q_opt", "ABCD"[i])} />
              </label>
            ))}
          </fieldset>
        ) : (
          <div className="field">
            <label htmlFor="q-n">{t("q_correct")}</label>
            <input id="q-n" name="numans" type="text" defaultValue={q?.type === "NUM" ? q.answer : ""} placeholder="60, 0.75, 3/4" />
          </div>
        )}
        <details className="field full qf-more" open={!!q?.imageId}>
          <summary>{t("q_more_image")}</summary>
          <input
            id="q-img" name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label={t("q_image")}
            onChange={(e) => {
              const f = e.target.files?.[0];
              setPreview(f ? URL.createObjectURL(f) : null);
            }}
          />
          <span className="muted" style={{ fontSize: 13 }}>{t("q_image_hint")}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img className="qimg" src={preview} alt="" /> : <QImage id={q?.imageId} />}
          {q?.imageId && !preview && (
            <label className="row" style={{ gap: 8 }}><input type="checkbox" name="removeImage" value="1" /> {t("q_image_rm")}</label>
          )}
        </details>
        <details className="field full qf-more" open={!!q && Object.values(q.explanation ?? {}).some(Boolean)}>
          <summary>{t("q_more_ex")}</summary>
          <LangFields prefix="ex" id="q-ex" label={t("q_ex_l")} values={q?.explanation ?? {}} locale={locale} ai={ai} multiline />
          <p className="muted" style={{ fontSize: 13 }}>{t("q_ex_hint")}</p>
        </details>
        {!q && tests.length > 0 && (
          <details className="field full qf-more">
            <summary>{t("q_more_tests")}</summary>
            <div className="days">
              {tests.map((x) => (
                <label key={x.id}><input type="checkbox" name="addTo" value={x.id} /> {x.name}</label>
              ))}
            </div>
          </details>
        )}
        {state.error && <div className="err full" role="alert">{state.error}</div>}
      </div>
      <div className="row end" style={{ marginTop: 20 }}>
        <Link className="btn ghost" href={`/${locale}/admin/questions`}>{t("cancel")}</Link>
        {q?.draft ? (
          <>
            <button className="btn" type="submit" disabled={pending}>{t("save")}</button>
            <button className="btn accent" type="submit" name="approve" value="1" disabled={pending}>{t("save")} + {t("q_approve")}</button>
          </>
        ) : (
          <button className="btn accent" type="submit" disabled={pending}>{t("save")}</button>
        )}
      </div>
    </form>
  );
}

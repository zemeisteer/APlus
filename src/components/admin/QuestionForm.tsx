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
    <form className="panel" onSubmit={noReset(action)} noValidate>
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
      <div className="form-grid">
        <div className="field">
          <label htmlFor="q-sec">{t("q_sec")}</label>
          <select id="q-sec" name="section" defaultValue={q?.section ?? "RW"}>
            <option value="RW">Reading &amp; Writing</option>
            <option value="MATH">Math</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="q-type">{t("q_type")}</label>
          <select id="q-type" name="type" value={type} onChange={(e) => setType(e.target.value as "MCQ" | "NUM")}>
            <option value="MCQ">{t("q_mcq")}</option>
            <option value="NUM">{t("q_num")}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="q-diff">{t("q_diff")}</label>
          <select id="q-diff" name="difficulty" defaultValue={q?.difficulty ?? "MEDIUM"}>
            {(["EASY", "MEDIUM", "HARD"] as const).map((d) => <option key={d} value={d}>{t(`d_${d}`)}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="q-topic">{t("q_topic")} *</label>
          <input id="q-topic" name="topic" type="text" maxLength={80} required list="q-topics" defaultValue={q?.topic ?? ""} placeholder="Algebra, Transitions…" />
          <datalist id="q-topics">{topics.map((x) => <option key={x} value={x} />)}</datalist>
        </div>
        <p className="muted full" style={{ fontSize: 13, margin: 0 }}>{t("q_math_hint")}</p>
        <div className="field full">
          <label htmlFor="q-pass">{t("q_passage")}</label>
          <textarea id="q-pass" name="passage" defaultValue={q?.passage ?? ""} />
        </div>
        <div className="field full">
          <label htmlFor="q-stem">{t("q_stem")}</label>
          <textarea id="q-stem" name="stem" defaultValue={q?.stem ?? ""} required />
        </div>
        <div className="field full">
          <label htmlFor="q-img">{t("q_image")}</label>
          <input
            id="q-img" name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif"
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
        </div>
        {type === "MCQ" ? (
          <>
            {[0, 1, 2, 3].map((i) => (
              <div className="field" key={i}>
                <label htmlFor={`q-o${i}`}>{t("q_opt", "ABCD"[i])}</label>
                <input id={`q-o${i}`} name={`o${i}`} type="text" defaultValue={q?.options[i] ?? ""} />
              </div>
            ))}
            <div className="field">
              <label htmlFor="q-c">{t("q_correct")}</label>
              <select id="q-c" name="correct" defaultValue={q?.type === "MCQ" ? q.answer : "0"}>
                {[0, 1, 2, 3].map((i) => <option key={i} value={i}>{"ABCD"[i]}</option>)}
              </select>
            </div>
          </>
        ) : (
          <div className="field">
            <label htmlFor="q-n">{t("q_correct")}</label>
            <input id="q-n" name="numans" type="text" defaultValue={q?.type === "NUM" ? q.answer : ""} placeholder="60, 0.75, 3/4" />
          </div>
        )}
        <div className="field full"><LangFields prefix="ex" id="q-ex" label={t("q_ex_l")} values={q?.explanation ?? {}} locale={locale} ai={ai} multiline /></div>
        <p className="muted full" style={{ fontSize: 13, marginTop: -8 }}>{t("q_ex_hint")}</p>
        {!q && tests.length > 0 && (
          <div className="field full">
            <span className="lbl">{t("ad_tests")}</span>
            <div className="days">
              {tests.map((x) => (
                <label key={x.id}><input type="checkbox" name="addTo" value={x.id} /> {x.name}</label>
              ))}
            </div>
          </div>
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

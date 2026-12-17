"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import { extractDrafts, generateDrafts, type AiQState } from "@/actions/ai";
import { noReset } from "@/components/noReset";
import { Modal } from "./ui";
import { toast } from "./feedback";

/** "Create with AI": write questions on a topic or pull them out of a PDF. Everything lands in Drafts. */
export function AiQuestions({ locale, enabled, topics, start = "gen", label, canSetup = false }: {
  locale: Locale; enabled: boolean; topics: string[]; start?: "gen" | "pdf"; label?: string; canSetup?: boolean;
}) {
  const t = getT(locale);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"gen" | "pdf">(start);
  if (!enabled) {
    // Shown, but switched off, with the reason and (for administrators) where to connect the key.
    return (
      <span className="ai-off">
        <button type="button" className="btn sm ghost" disabled aria-describedby="ai-off-tip">✦ {label ?? t("ai_btn")}</button>
        <span id="ai-off-tip" className="ai-off-note">{t("ai_off_short")}</span>
        {canSetup && <a className="btn sm text" href={`/${locale}/admin/settings/keys`}>{t("ai_connect")}</a>}
      </span>
    );
  }
  return (
    <>
      <button type="button" className="btn sm ghost" onClick={() => setOpen(true)}>✦ {label ?? t("ai_btn")}</button>
      {open && (
        <Modal title={t("ai_h")} onClose={() => setOpen(false)} locale={locale} wide>
          <p className="note" style={{ marginTop: 0 }}>{t("ai_lead")}</p>
          <div className="tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "gen"} onClick={() => setTab("gen")}>{t("ai_tab_gen")}</button>
            <button type="button" role="tab" aria-selected={tab === "pdf"} onClick={() => setTab("pdf")}>{t("ai_tab_pdf")}</button>
          </div>
          {tab === "gen" ? (
            <AiForm locale={locale} kind="gen" topics={topics} onDone={() => setOpen(false)} />
          ) : (
            <AiForm locale={locale} kind="pdf" topics={topics} onDone={() => setOpen(false)} />
          )}
        </Modal>
      )}
    </>
  );
}

function AiForm({ locale, kind, topics, onDone }: { locale: Locale; kind: "gen" | "pdf"; topics: string[]; onDone: () => void }) {
  const t = getT(locale);
  const router = useRouter();
  const [state, action, pending] = useActionState<AiQState, FormData>(kind === "gen" ? generateDrafts : extractDrafts, {});
  const seen = useRef<AiQState | null>(null);
  useEffect(() => {
    if (state.created && seen.current !== state) {
      seen.current = state;
      toast(t("ai_done", state.created));
      onDone();
      router.push(`/${locale}/admin/questions?s=drafts`);
    }
  }, [state, locale, onDone, router, t]);
  return (
    <form method="post" onSubmit={noReset(action)} aria-busy={pending}>
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        {kind === "gen" ? (
          <>
            <div className="field full">
              <label htmlFor="ai-topic">{t("ai_topic")} *</label>
              <input id="ai-topic" name="topic" type="text" required maxLength={120} list="ai-topics" placeholder="Linear equations, Transitions…" />
              <datalist id="ai-topics">{topics.map((x) => <option key={x} value={x} />)}</datalist>
            </div>
            <div className="field">
              <label htmlFor="ai-sec">{t("q_sec")}</label>
              <select id="ai-sec" name="section" defaultValue="MATH">
                <option value="RW">Reading &amp; Writing</option>
                <option value="MATH">Math</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ai-diff">{t("q_diff")}</label>
              <select id="ai-diff" name="difficulty" defaultValue="MEDIUM">
                {(["EASY", "MEDIUM", "HARD"] as const).map((d) => <option key={d} value={d}>{t(`d_${d}`)}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ai-n">{t("ai_count")}</label>
              <input id="ai-n" name="count" type="number" min={1} max={20} defaultValue={5} />
            </div>
          </>
        ) : (
          <>
            <div className="field full">
              <label htmlFor="ai-pdf">{t("ai_pdf")} *</label>
              <input id="ai-pdf" name="pdf" type="file" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp" required />
              <span className="hint">{t("ai_pdf_hint")}</span>
            </div>
            <div className="field">
              <label htmlFor="ai-sec2">{t("q_sec")}</label>
              <select id="ai-sec2" name="section" defaultValue="">
                <option value="">{t("ai_section_any")}</option>
                <option value="RW">Reading &amp; Writing</option>
                <option value="MATH">Math</option>
              </select>
            </div>
          </>
        )}
        <div className="field full">
          <label htmlFor={`ai-x-${kind}`}>{t("ai_extra")}</label>
          <textarea id={`ai-x-${kind}`} name="extra" rows={2} maxLength={1000} placeholder={t("ai_extra_ph")} />
        </div>
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        {pending && <p className="muted full" role="status">{t("ai_busy")}</p>}
      </div>
      <div className="row end" style={{ marginTop: 18 }}>
        <button type="button" className="btn ghost" onClick={onDone}>{t("cancel")}</button>
        <button type="submit" className="btn accent" disabled={pending}>{pending ? "…" : kind === "gen" ? t("ai_generate") : t("ai_extract")}</button>
      </div>
    </form>
  );
}

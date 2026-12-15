"use client";
import { useMemo, useState } from "react";
import { getT, type Locale } from "@/lib/i18n";

type Diff = "EASY" | "MEDIUM" | "HARD";
export type BankQ = {
  id: string; section: "RW" | "MATH"; difficulty: Diff; topic: string; stem: string;
  type: "MCQ" | "NUM"; options: string[]; answer: string; imageId: string | null;
};
const DIFFS: Diff[] = ["EASY", "MEDIUM", "HARD"];
const SEC = { RW: "R&W", MATH: "Math" } as const;

/**
 * Where a test's questions come from: the bank (filtered by difficulty and topic) or a hand-picked list.
 * Shows how many questions each choice gives per section and difficulty, so gaps are visible before saving.
 */
export function TestSource({
  locale, bank, useAll, diffs, topics, picked, modular, sizes,
}: {
  locale: Locale; bank: BankQ[]; useAll: boolean; diffs: Diff[]; topics: string[]; picked: string[];
  modular: boolean; sizes: { RW: number; MATH: number };
}) {
  const t = getT(locale);
  const [src, setSrc] = useState<"bank" | "pick">(useAll ? "bank" : "pick");
  const [dSel, setDSel] = useState<Diff[]>(diffs.length ? diffs : DIFFS);
  const [tSel, setTSel] = useState<string[]>(topics);
  const [pick, setPick] = useState<Set<string>>(new Set(picked));
  const [fSec, setFSec] = useState("");
  const [fDiff, setFDiff] = useState("");
  const [fTopic, setFTopic] = useState("");
  const [q, setQ] = useState("");

  const allTopics = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of bank) if (x.topic) m.set(x.topic, (m.get(x.topic) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [bank]);

  const pool = useMemo(() => {
    if (src === "pick") return bank.filter((x) => pick.has(x.id));
    const low = new Set(tSel.map((x) => x.toLowerCase()));
    return bank.filter((x) => dSel.includes(x.difficulty) && (!low.size || low.has(x.topic.toLowerCase())));
  }, [src, bank, pick, dSel, tSel]);

  const counts = (["RW", "MATH"] as const).map((s) => {
    const of = pool.filter((x) => x.section === s);
    const by = Object.fromEntries(DIFFS.map((d) => [d, of.filter((x) => x.difficulty === d).length])) as Record<Diff, number>;
    return { s, total: of.length, by };
  });

  const shown = bank.filter(
    (x) =>
      (!fSec || x.section === fSec) &&
      (!fDiff || x.difficulty === fDiff) &&
      (!fTopic || x.topic === fTopic) &&
      (!q || x.stem.toLowerCase().includes(q.toLowerCase())),
  );
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <fieldset className="field full src-box">
      <legend className="lbl">{t("t_source_h")}</legend>
      <div className="src-opts">
        <label className={`src-opt${src === "bank" ? " on" : ""}`}>
          <input type="radio" name="source" value="bank" checked={src === "bank"} onChange={() => setSrc("bank")} />
          <span>{t("t_src_bank")}</span>
        </label>
        <label className={`src-opt${src === "pick" ? " on" : ""}`}>
          <input type="radio" name="source" value="pick" checked={src === "pick"} onChange={() => setSrc("pick")} />
          <span>{t("t_src_pick")}</span>
        </label>
      </div>

      {src === "bank" && (
        <div className="form-grid" style={{ marginTop: 14 }}>
          <div className="field full">
            <span className="lbl">{t("t_bank_diff")}</span>
            <div className="pills">
              {DIFFS.map((d) => (
                <label className="pill" key={d}>
                  <input type="checkbox" name="bankDiff" value={d} checked={dSel.includes(d)} onChange={() => setDSel(toggle(dSel, d))} />
                  <span>{t(`d_${d}`)}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="field full">
            <span className="lbl">{t("t_bank_topics")}</span>
            <div className="pills">
              {allTopics.map(([name, n]) => (
                <label className="pill" key={name}>
                  <input type="checkbox" name="bankTopic" value={name} checked={tSel.includes(name)} onChange={() => setTSel(toggle(tSel, name))} />
                  <span>{name} <small className="muted">{n}</small></span>
                </label>
              ))}
              {allTopics.length === 0 && <span className="muted">—</span>}
            </div>
          </div>
        </div>
      )}

      <div className="pool-box" aria-live="polite">
        <b>{t("t_pool_h")}: {pool.length}</b>
        <table className="pool-t">
          <thead><tr><th /><th className="num">{t("d_EASY")}</th><th className="num">{t("d_MEDIUM")}</th><th className="num">{t("d_HARD")}</th><th className="num">Σ</th></tr></thead>
          <tbody>
            {counts.map((c) => (
              <tr key={c.s}>
                <th>{SEC[c.s]}</th>
                {DIFFS.map((d) => <td className="num" key={d}>{c.by[d]}</td>)}
                <td className="num"><b>{c.total}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
        {modular &&
          counts
            .filter((c) => c.total > 0 && (c.total < sizes[c.s] * 2 || c.by.HARD < sizes[c.s] / 2 || c.by.EASY < sizes[c.s] / 2))
            .map((c) => <p className="warn-line" key={c.s}>⚠ {t("t_pool_warn", SEC[c.s])}</p>)}
      </div>

      {src === "pick" && (
        <div style={{ marginTop: 14 }}>
          <div className="toolbar">
            <input type="search" className="grow" placeholder={t("search")} aria-label={t("t_filter_q")} value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="sel-s" aria-label={t("q_sec")} value={fSec} onChange={(e) => setFSec(e.target.value)}>
              <option value="">{t("q_sec")}: —</option>
              <option value="RW">R&W</option>
              <option value="MATH">Math</option>
            </select>
            <select className="sel-s" aria-label={t("q_diff")} value={fDiff} onChange={(e) => setFDiff(e.target.value)}>
              <option value="">{t("q_filter_diff")}</option>
              {DIFFS.map((d) => <option key={d} value={d}>{t(`d_${d}`)}</option>)}
            </select>
            <select className="sel-s" aria-label={t("q_topic")} value={fTopic} onChange={(e) => setFTopic(e.target.value)}>
              <option value="">{t("q_filter_topic")}</option>
              {allTopics.map(([name]) => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
          <p className="muted" style={{ fontSize: 13 }}>{t("t_selected", pick.size)} · {t("t_pick_hint")}</p>
          {/* Picked questions outside the current filter still go with the form. */}
          {[...pick].filter((id) => !shown.some((x) => x.id === id)).map((id) => <input key={id} type="hidden" name="q" value={id} />)}
          <div className="qpick">
            {shown.map((x) => (
              <div key={x.id} className={`qrow${pick.has(x.id) ? " on" : ""}`}>
                <label>
                  <input
                    type="checkbox"
                    name="q"
                    value={x.id}
                    checked={pick.has(x.id)}
                    onChange={() => setPick((p) => { const n = new Set(p); if (n.has(x.id)) n.delete(x.id); else n.add(x.id); return n; })}
                  />
                  <span className="qrow-tags">
                    <span className="chip">{SEC[x.section]}</span>
                    <span className={`chip d-${x.difficulty.toLowerCase()}`}>{t(`d_${x.difficulty}`)}</span>
                    {x.topic && <span className="chip">{x.topic}</span>}
                    {x.imageId && <span className="chip" title={t("q_image")}>🖼</span>}
                  </span>
                  <span className="qrow-stem">{x.stem.length > 220 ? x.stem.slice(0, 220) + "…" : x.stem}</span>
                </label>
                {x.type === "MCQ" ? (
                  <ol className="qrow-opts" type="A">
                    {x.options.map((o, i) => (
                      <li key={i} className={String(i) === x.answer ? "ok" : undefined}>
                        {o.length > 90 ? o.slice(0, 90) + "…" : o}
                        {String(i) === x.answer && <b aria-label={t("col_ans")}> ✓</b>}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="qrow-num">{t("col_ans")}: <b className="mono">{x.answer}</b></p>
                )}
              </div>
            ))}
            {shown.length === 0 && <p className="muted">{t("empty")}</p>}
          </div>
        </div>
      )}
    </fieldset>
  );
}

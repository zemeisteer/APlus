"use client";
import { useActionState, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { getT, type Locale } from "@/lib/i18n";
import { FIELDS, type Kind, type Mapping } from "@/lib/import-rules";
import { readImportFile, runImport, type ImportResult, type ReadResult } from "@/actions/import";
import { toast } from "./feedback";

/** Upload -> match columns -> check rows -> confirm. Nothing is saved before "Confirm and import". */
export function ImportWizard({ kind, locale }: { kind: Kind; locale: Locale }) {
  const t = getT(locale);
  const [file, readAction, reading] = useActionState<ReadResult, FormData>(readImportFile, {});
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [check, setCheck] = useState<ImportResult | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, start] = useTransition();
  const [fileKey, setFileKey] = useState(0);
  const map = mapping ?? file.mapping ?? null;
  const fields = FIELDS[kind];
  const missing = map ? fields.filter((f) => f.required && (map[f.key] ?? -1) < 0) : [];
  const preview = useMemo(() => (file.rows ?? []).slice(0, 8), [file.rows]);
  const shown = map ? fields.filter((f) => map[f.key] >= 0) : [];

  const reset = () => { setMapping(null); setCheck(null); setResult(null); setFileKey((k) => k + 1); };

  if (result?.done !== undefined) {
    const pwCsv = result.passwords?.length
      ? "﻿" + [["name", "phone", "password"], ...result.passwords.map((p) => [p.name, "+" + p.phone, p.password])]
          .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\r\n")
      : "";
    return (
      <section className="panel">
        <div className="note ok" role="status">{t("io_done", result.done)}</div>
        {!!result.bad && <p className="muted">{t("io_rows_bad", result.bad)}</p>}
        {pwCsv && (
          <div className="pw-list">
            <h3>{t("io_pw_h")}</h3>
            <p className="muted">{t("io_pw_note")}</p>
            <a className="btn accent" download={`passwords-${new Date().toISOString().slice(0, 10)}.csv`} href={`data:text/csv;charset=utf-8,${encodeURIComponent(pwCsv)}`}>{t("io_pw_dl")}</a>
            <div className="tbl-wrap" style={{ marginTop: 12 }}>
              <table className="tight">
                <tbody>
                  {result.passwords!.slice(0, 50).map((p) => (
                    <tr key={p.phone}><td>{p.name}</td><td className="mono">+{p.phone}</td><td className="mono"><b>{p.password}</b></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <div className="row" style={{ marginTop: 16 }}>
          <button type="button" className="btn ghost" onClick={reset}>{t("io_again")}</button>
          <Link className="btn" href={`/${locale}/admin/${kind}`}>{t("back")}</Link>
        </div>
      </section>
    );
  }

  return (
    <>
      <form method="post"
        key={fileKey}
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          setMapping(null);
          setCheck(null);
          const fd = new FormData(e.currentTarget);
          start(() => readAction(fd));
        }}
      >
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="kind" value={kind} />
        <div className="row" style={{ alignItems: "end", flexWrap: "wrap" }}>
          <div className="field" style={{ flex: "1 1 280px" }}>
            <label htmlFor="io-file">{t("io_file")}</label>
            <input id="io-file" name="file" type="file" required accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
          </div>
          <button className="btn" type="submit" disabled={reading}>{t("io_read")}</button>
        </div>
        {file.error && <div className="err" role="alert" style={{ marginTop: 10 }}>{file.error}</div>}
      </form>

      {file.headers && map && (
        <section className="panel">
          <h3>{t("io_step_map")}</h3>
          <div className="imap">
            <div className="imap-h"><span>{t("io_field")}</span><span>{t("io_column")}</span></div>
            {fields.map((f) => (
              <label key={f.key} className="imap-r">
                <span>
                  {t(f.label)}
                  {f.required && <small className="req"> · {t("io_required")}</small>}
                </span>
                <select
                  name={`map-${f.key}`}
                  value={map[f.key] ?? -1}
                  onChange={(e) => { setCheck(null); setMapping({ ...map, [f.key]: Number(e.target.value) }); }}
                >
                  <option value={-1}>{t("io_skip")}</option>
                  {file.headers!.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
              </label>
            ))}
          </div>
          <h4 className="sub">{t("io_preview")}</h4>
          <div className="prev-scroll">
            <table className="tight">
              <thead><tr><th>#</th>{shown.map((f) => <th key={f.key}>{t(f.label)}</th>)}</tr></thead>
              <tbody>
                {preview.map((r, i) => (
                  <tr key={i}><td className="muted">{i + 2}</td>{shown.map((f) => <td key={f.key}>{r[map[f.key]]}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          {file.rows!.length > preview.length && <p className="hint">{t("io_more_rows", file.rows!.length - preview.length)}</p>}
          {missing.length > 0 && <div className="err">{missing.map((f) => t("io_e_required", t(f.label))).join(" · ")}</div>}
          <div className="row end" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="btn"
              disabled={busy || missing.length > 0}
              onClick={() => start(async () => setCheck(await runImport(kind, file.rows!, map, true, locale)))}
            >
              {t("io_validate")}
            </button>
          </div>
        </section>
      )}

      {check && (
        <section className="panel">
          <h3>{t("io_step_check")}</h3>
          {check.error && <div className="err">{check.error}</div>}
          <div className="chips" style={{ marginBottom: 12 }}>
            <span className="chip good">{t("io_rows_ok", check.ok ?? 0)}</span>
            {!!check.bad && <span className="chip bad">{t("io_rows_bad", check.bad)}</span>}
          </div>
          {!!check.checked?.length && (
            <div className="prev-scroll" style={{ maxHeight: 340 }}>
              <table className="tight io-errors">
                <thead><tr><th>{t("io_row")}</th><th>{t("io_error")}</th></tr></thead>
                <tbody>
                  {check.checked.slice(0, 300).map((c) => (
                    <tr key={c.row}><td className="mono">{c.row}</td><td>{c.errors.join("; ")}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="row end" style={{ marginTop: 14 }}>
            <button type="button" className="btn ghost" onClick={reset}>{t("io_again")}</button>
            <button
              type="button"
              className="btn accent"
              disabled={busy || !check.ok}
              onClick={() =>
                start(async () => {
                  const r = await runImport(kind, file.rows!, map!, false, locale);
                  if (r.error) toast(r.error, "err");
                  else { setResult(r); toast(t("io_done", r.done ?? 0)); }
                })
              }
            >
              {t("io_confirm")} ({check.ok ?? 0})
            </button>
          </div>
        </section>
      )}
    </>
  );
}

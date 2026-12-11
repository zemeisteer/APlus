"use client";
import { useActionState } from "react";
import Link from "next/link";
import { getT, type Locale } from "@/lib/i18n";
import { importQuestions, type ImportState } from "@/actions/admin";

export function ImportForm({ locale, tests }: { locale: Locale; tests: { id: string; name: string }[] }) {
  const t = getT(locale);
  const [state, action, pending] = useActionState<ImportState, FormData>(importQuestions, {});
  return (
    <form action={action}>
      <input type="hidden" name="locale" value={locale} />
      <div className="form-grid">
        <div className="field full">
          <label htmlFor="imp-file">{t("imp_file")}</label>
          <input id="imp-file" name="file" type="file" accept=".csv,text/csv" required />
        </div>
        {tests.length > 0 && (
          <div className="field full">
            <span className="lbl">{t("imp_add")}</span>
            <div className="days">
              {tests.map((x) => (
                <label key={x.id}><input type="checkbox" name="addTo" value={x.id} /> {x.name}</label>
              ))}
            </div>
          </div>
        )}
        {state.error && <div className="err full" role="alert">{state.error}</div>}
        {state.rows && (
          <div className="err full" role="alert">
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {state.rows.map((r, i) => <li key={i}>{t("imp_row", r.row, r.msg)}</li>)}
            </ul>
          </div>
        )}
      </div>
      <div className="row end" style={{ marginTop: 20 }}>
        <Link className="btn ghost" href={`/${locale}/admin/questions`}>{t("cancel")}</Link>
        <button className="btn accent" type="submit" disabled={pending}>{t("imp_btn")}</button>
      </div>
    </form>
  );
}

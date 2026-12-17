"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import { changeKey, type KeyState } from "@/actions/keys";
import { noReset } from "@/components/noReset";
import { toast } from "./feedback";

/** One integration key: current state, a write-only field and the 2FA code that every change needs. */
export function KeyRow({ locale, name, shown, source, plain, can, updated }: {
  locale: Locale; name: string; shown: string; source: "panel" | "env" | "none"; plain: boolean; can: boolean; updated: string;
}) {
  const t = getT(locale);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<KeyState, FormData>(changeKey, {});
  useEffect(() => {
    if (state.ok) { toast(state.ok); setOpen(false); router.refresh(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <li className={`keyrow${open ? " open" : ""}`}>
      <div className="keyrow-h">
        <code className="keyname">{name}</code>
        <span className={`chip ${source === "none" ? "" : "good"}`}>{t(`key_src_${source}`)}</span>
        <span className="mono keyval">{shown || "—"}</span>
        {updated && <span className="muted keyupd">{updated}</span>}
        {can && <button type="button" className="btn sm ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{t(open ? "cancel" : source === "panel" ? "key_change" : "key_set")}</button>}
      </div>
      {open && (
        <form method="post" className="keyrow-f" onSubmit={noReset(action)} autoComplete="off">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="name" value={name} />
          <label className="field">
            <span className="lbl">{t("key_new_value")}</span>
            <input name="value" type={plain ? "text" : "password"} autoComplete="new-password" spellCheck={false} maxLength={2000} />
          </label>
          <label className="field">
            <span className="lbl">{t("key_code")}</span>
            <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} pattern="\d{6}" required className="mono" placeholder="000000" />
          </label>
          <div className="row">
            <button className="btn sm accent" type="submit" name="op" value="set" disabled={pending}>{t("save")}</button>
            {source === "panel" && <button className="btn sm text" type="submit" name="op" value="clear" disabled={pending} formNoValidate>{t("key_clear")}</button>}
          </div>
          {state.error && <div className="err" role="alert">{state.error}</div>}
        </form>
      )}
    </li>
  );
}

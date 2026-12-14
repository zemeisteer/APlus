"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/dict";

/* ---------- toasts ---------- */

type ToastKind = "ok" | "err" | "info";
type ToastMsg = { id: number; text: string; kind: ToastKind };

/** Show a short message in the corner. Works from any client component inside the admin shell. */
export function toast(text: string, kind: ToastKind = "ok") {
  window.dispatchEvent(new CustomEvent("aplus:toast", { detail: { text, kind } }));
}

/** URL flags that server actions add after a redirect, and the message each one shows. */
const URL_TOASTS: [string, DictKey][] = [
  ["saved", "toast_saved"],
  ["deleted", "toast_deleted"],
  ["pw", "pw_changed"],
  ["profile", "acc_saved_profile"],
];

function UrlToasts({ locale }: { locale: Locale }) {
  const sp = useSearchParams();
  const path = usePathname();
  const shown = useRef("");
  useEffect(() => {
    const t = getT(locale);
    const key = path + "?" + sp.toString();
    if (shown.current === key) return;
    shown.current = key;
    for (const [flag, msg] of URL_TOASTS) if (sp.get(flag)) toast(t(msg));
  }, [sp, path, locale]);
  return null;
}

export function Toaster({ locale }: { locale: Locale }) {
  const [list, setList] = useState<ToastMsg[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ text: string; kind: ToastKind }>).detail;
      const id = ++n;
      setList((l) => [...l.slice(-3), { id, ...d }]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), d.kind === "err" ? 6000 : 3200);
    };
    window.addEventListener("aplus:toast", on);
    return () => window.removeEventListener("aplus:toast", on);
  }, []);
  return (
    <>
      <Suspense fallback={null}><UrlToasts locale={locale} /></Suspense>
      <div className="toasts" role="status" aria-live="polite">
        {list.map((m) => (
          <div key={m.id} className={`toast-i ${m.kind}`}>
            <span aria-hidden>{m.kind === "err" ? "!" : "✓"}</span>
            {m.text}
          </div>
        ))}
      </div>
    </>
  );
}

/* ---------- confirmation dialog ---------- */

type Ask = { message: string; yes: string; danger: boolean; resolve: (v: boolean) => void };

/** Ask before doing something that cannot be undone. Resolves to true when the user agrees. */
export function confirmDialog(message: string, opts: { yes?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent("aplus:confirm", { detail: { message, yes: opts.yes ?? "", danger: opts.danger ?? true, resolve } }));
  });
}

export function ConfirmHost({ locale }: { locale: Locale }) {
  const t = getT(locale);
  const [ask, setAsk] = useState<Ask | null>(null);
  const yesRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const on = (e: Event) => setAsk((e as CustomEvent<Ask>).detail);
    window.addEventListener("aplus:confirm", on);
    return () => window.removeEventListener("aplus:confirm", on);
  }, []);
  const done = useCallback((v: boolean) => {
    setAsk((a) => {
      a?.resolve(v);
      return null;
    });
  }, []);
  useEffect(() => {
    if (!ask) return;
    yesRef.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") done(false); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [ask, done]);
  if (!ask) return null;
  return (
    <div className="modal-bg center" onClick={(e) => { if (e.target === e.currentTarget) done(false); }}>
      <div className="modal confirm" role="alertdialog" aria-modal="true" aria-labelledby="cf-h" aria-describedby="cf-m">
        <h3 id="cf-h">{t("confirm_h")}</h3>
        <p id="cf-m">{ask.message}</p>
        <div className="row end">
          <button type="button" className="btn ghost" onClick={() => done(false)}>{t("cancel")}</button>
          <button type="button" ref={yesRef} className={`btn ${ask.danger ? "danger" : "accent"}`} onClick={() => done(true)}>{ask.yes || t("confirm_yes")}</button>
        </div>
      </div>
    </div>
  );
}

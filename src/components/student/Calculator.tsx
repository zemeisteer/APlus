"use client";
import { useEffect, useRef, useState } from "react";
import { getT, type Locale } from "@/lib/i18n";

type Calc = { destroy(): void; resize(): void };
type DesmosApi = { GraphingCalculator(el: HTMLElement, opts: Record<string, unknown>): Calc };

let loading: Promise<DesmosApi> | null = null;

/** Loads the Desmos API once per page. The key is Desmos's public browser key: it is kept in a server env var
 *  and handed down only to pages that show the calculator. */
function loadDesmos(apiKey: string): Promise<DesmosApi> {
  const w = window as unknown as { Desmos?: DesmosApi };
  if (w.Desmos) return Promise.resolve(w.Desmos);
  loading ??= new Promise<DesmosApi>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://www.desmos.com/api/v1.11/calculator.js?apiKey=${encodeURIComponent(apiKey)}`;
    s.async = true;
    s.onload = () => (w.Desmos ? resolve(w.Desmos) : reject(new Error("no Desmos")));
    s.onerror = () => { loading = null; s.remove(); reject(new Error("load failed")); };
    document.head.appendChild(s);
  });
  return loading;
}

/** A floating graphing calculator. It stays mounted while hidden, so the student's work is kept between questions. */
export function Calculator({ apiKey, locale, open, onClose }: { apiKey: string; locale: Locale; open: boolean; onClose: () => void }) {
  const t = getT(locale);
  const box = useRef<HTMLDivElement>(null);
  const calc = useRef<Calc | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "fail">("idle");
  const [wide, setWide] = useState(false);

  useEffect(() => {
    if (!open || calc.current || state === "loading") return;
    setState("loading");
    loadDesmos(apiKey)
      .then((D) => {
        if (!box.current) return;
        calc.current = D.GraphingCalculator(box.current, {
          keypad: true, expressions: true, settingsMenu: false, zoomButtons: true, border: false,
          language: locale === "ru" ? "ru" : "en",
        });
        setState("ready");
      })
      .catch(() => setState("fail"));
  }, [open, apiKey, locale, state]);

  useEffect(() => { if (open) calc.current?.resize(); }, [open, wide]);
  useEffect(() => () => calc.current?.destroy(), []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);

  return (
    <aside className={`calc${wide ? " wide" : ""}`} hidden={!open} role="dialog" aria-label={t("calc_h")}>
      <div className="calc-bar">
        <b>{t("calc_h")}</b>
        <span className="spacer" />
        <button type="button" className="btn sm text only-d" onClick={() => setWide((w) => !w)} aria-pressed={wide} aria-label="↔">↔</button>
        <button type="button" className="btn sm text" onClick={onClose} aria-label={t("close")}>✕</button>
      </div>
      <div className="calc-body">
        {state === "loading" && <p className="muted calc-msg">{t("calc_loading")}</p>}
        {state === "fail" && (
          <p className="err calc-msg" role="alert">
            {t("calc_fail")} <button type="button" className="btn sm ghost" onClick={() => setState("idle")}>{t("pay_refresh")}</button>
          </p>
        )}
        <div ref={box} className="calc-host" />
      </div>
    </aside>
  );
}

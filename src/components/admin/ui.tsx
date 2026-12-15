"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { getT, type Locale } from "@/lib/i18n";

/* ---------- modal ---------- */

export function Modal({ title, onClose, children, wide, locale }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; locale: Locale }) {
  const t = getT(locale);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input:not([type=hidden]),select,textarea")?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    document.body.classList.add("noscroll");
    return () => {
      window.removeEventListener("keydown", key);
      document.body.classList.remove("noscroll");
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={id} ref={ref}>
        <div className="modal-h">
          <h3 id={id}>{title}</h3>
          <button type="button" className="modal-x" aria-label={t("close_x")} onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- date and time pickers ---------- */

const MONTHS: Record<Locale, string[]> = {
  uz: ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  ru: ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"],
};
const WEEK: Record<Locale, string[]> = {
  uz: ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"],
  en: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
  ru: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"],
};
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (v?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v ?? "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};

function useLoc(): Locale {
  const p = useParams<{ locale?: string }>();
  return p?.locale === "en" || p?.locale === "ru" ? p.locale : "uz";
}

/** Closes a popover on an outside click or Escape. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", out);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", key); };
  }, [open]);
  return { open, setOpen, box };
}

type PickerProps = {
  id?: string; name?: string; defaultValue?: string; value?: string; onChange?: (v: string) => void;
  min?: string; max?: string; required?: boolean; "aria-label"?: string; placeholder?: string; className?: string;
};

/** Calendar date picker in the site's style. Submits YYYY-MM-DD under `name`. */
export function DateInput({ id, name, defaultValue, value, onChange, min, max, required, placeholder, className, ...rest }: PickerProps) {
  const locale = useLoc();
  const t = getT(locale);
  const [val, setVal] = useState(value ?? defaultValue ?? "");
  useEffect(() => { if (value !== undefined) setVal(value); }, [value]);
  const { open, setOpen, box } = usePopover();
  const sel = parseYmd(val);
  const [view, setView] = useState(() => { const d = sel ?? new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const lo = parseYmd(min), hi = parseYmd(max);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const set = (v: string) => { setVal(v); onChange?.(v); setOpen(false); };
  const first = (view.getDay() + 6) % 7;
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => new Date(view.getFullYear(), view.getMonth(), i + 1))];
  const off = (d: Date) => (!!lo && d < lo) || (!!hi && d > hi);
  const shown = sel ? `${pad(sel.getDate())}.${pad(sel.getMonth() + 1)}.${sel.getFullYear()}` : "";
  return (
    <div className={`pk${className ? " " + className : ""}`} ref={box}>
      {name && <input type="hidden" name={name} value={val} />}
      <button
        type="button" id={id} className={`pk-btn${val ? "" : " empty"}`} aria-haspopup="dialog" aria-expanded={open}
        aria-label={rest["aria-label"]} aria-required={required}
        onClick={() => { if (!open && sel) setView(new Date(sel.getFullYear(), sel.getMonth(), 1)); setOpen(!open); }}
      >
        <span>{shown || placeholder || t("dp_pick")}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
      </button>
      {open && (
        <div className="pk-pop" role="dialog" aria-label={rest["aria-label"] ?? t("dp_pick")}>
          <div className="pk-head">
            <button type="button" className="pk-nav" aria-label="‹" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}>‹</button>
            <b>{MONTHS[locale][view.getMonth()]} {view.getFullYear()}</b>
            <button type="button" className="pk-nav" aria-label="›" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}>›</button>
          </div>
          <div className="pk-grid">
            {WEEK[locale].map((w) => <span key={w} className="pk-w">{w}</span>)}
            {cells.map((d, i) => d ? (
              <button
                key={i} type="button" disabled={off(d)}
                className={`pk-d${sel && ymd(d) === ymd(sel) ? " on" : ""}${ymd(d) === ymd(today) ? " now" : ""}`}
                onClick={() => set(ymd(d))}
              >{d.getDate()}</button>
            ) : <span key={i} />)}
          </div>
          <div className="pk-foot">
            <button type="button" className="btn sm text" onClick={() => set("")}>{t("dp_clear")}</button>
            <button type="button" className="btn sm ghost" disabled={off(today)} onClick={() => set(ymd(today))}>{t("dp_today")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** 24-hour time picker (5-minute steps). Submits HH:MM under `name`. */
export function TimeInput({ id, name, defaultValue, value, onChange, required, placeholder, className, ...rest }: PickerProps) {
  const locale = useLoc();
  const t = getT(locale);
  const [val, setVal] = useState(value ?? defaultValue ?? "");
  useEffect(() => { if (value !== undefined) setVal(value); }, [value]);
  const { open, setOpen, box } = usePopover();
  const [h, m] = /^\d{2}:\d{2}$/.test(val) ? val.split(":") : ["", ""];
  const hours = Array.from({ length: 24 }, (_, i) => pad(i));
  const mins = Array.from({ length: 12 }, (_, i) => pad(i * 5));
  if (m && !mins.includes(m)) mins.push(m);
  const set = (nh: string, nm: string, close = false) => {
    const v = `${nh || "09"}:${nm || "00"}`;
    setVal(v); onChange?.(v);
    if (close) setOpen(false);
  };
  const hRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) hRef.current?.querySelector<HTMLElement>(".on")?.scrollIntoView({ block: "center" });
  }, [open]);
  return (
    <div className={`pk${className ? " " + className : ""}`} ref={box}>
      {name && <input type="hidden" name={name} value={val} />}
      <button
        type="button" id={id} className={`pk-btn${val ? "" : " empty"}`} aria-haspopup="dialog" aria-expanded={open}
        aria-label={rest["aria-label"]} aria-required={required} onClick={() => setOpen(!open)}
      >
        <span>{val || placeholder || "--:--"}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      </button>
      {open && (
        <div className="pk-pop pk-time" role="dialog" aria-label={rest["aria-label"] ?? t("tp_pick")}>
          <div className="pk-cols">
            <div className="pk-col" ref={hRef} aria-label={t("tp_hour")}>
              {hours.map((x) => <button key={x} type="button" className={x === h ? "on" : undefined} onClick={() => set(x, m)}>{x}</button>)}
            </div>
            <div className="pk-col" aria-label={t("tp_min")}>
              {mins.map((x) => <button key={x} type="button" className={x === m ? "on" : undefined} onClick={() => set(h, x, true)}>{x}</button>)}
            </div>
          </div>
          <div className="pk-foot">
            <button type="button" className="btn sm text" onClick={() => { setVal(""); onChange?.(""); setOpen(false); }}>{t("dp_clear")}</button>
            <button type="button" className="btn sm ghost" onClick={() => setOpen(false)}>OK</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- searchable picker ---------- */

export type Opt = { id: string; label: string; sub?: string; search?: string };

const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ‘’'`ʻʼ]/g, "");

/**
 * Type to search, pick with the mouse or arrow keys + Enter. Submits the chosen id under `name`.
 * Searches the label, the sub line and an optional extra text (e.g. phone digits).
 */
export function Combobox({
  name, options, locale, placeholder, value, onChange, required, id, ariaLabel,
}: {
  name: string; options: Opt[]; locale: Locale; placeholder?: string; value?: string; onChange?: (id: string) => void;
  required?: boolean; id?: string; ariaLabel?: string;
}) {
  const t = getT(locale);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(value ?? "");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (value !== undefined) setSel(value); }, [value]);
  // A choice that is no longer in the list (e.g. after a group filter) is cleared.
  useEffect(() => {
    if (sel && !options.some((o) => o.id === sel)) { setSel(""); onChange?.(""); }
  }, [options, sel, onChange]);
  const found = useMemo(() => {
    const f = fold(q.trim());
    const digits = q.replace(/\D/g, "");
    const list = !f ? options : options.filter((o) => fold(`${o.label} ${o.sub ?? ""} ${o.search ?? ""}`).includes(f) || (digits.length >= 3 && (o.search ?? "").includes(digits)));
    return list.slice(0, 80);
  }, [q, options]);
  useEffect(() => setHi(0), [q]);
  useEffect(() => {
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", out);
    return () => document.removeEventListener("mousedown", out);
  }, []);
  const choose = (o: Opt) => {
    setSel(o.id);
    onChange?.(o.id);
    setOpen(false);
    setQ("");
  };
  const cur = options.find((o) => o.id === sel);
  return (
    <div className="cbx" ref={box}>
      <input type="hidden" name={name} value={sel} />
      {cur && !open ? (
        <div className="cbx-pick">
          <span><b>{cur.label}</b>{cur.sub && <small> · {cur.sub}</small>}</span>
          <button type="button" className="btn sm text" onClick={() => setOpen(true)}>
            {t("edit")}
          </button>
        </div>
      ) : (
        <input
          id={id}
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          autoComplete="off"
          placeholder={placeholder ?? t("search_ph")}
          value={q}
          required={required && !sel}
          autoFocus={!!cur}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHi((h) => Math.min(found.length - 1, h + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
            else if (e.key === "Enter" && open && found[hi]) { e.preventDefault(); choose(found[hi]); }
            else if (e.key === "Escape") setOpen(false);
          }}
        />
      )}
      {open && (
        <ul className="cbx-list" id={listId} role="listbox">
          {found.map((o, i) => (
            <li
              key={o.id}
              role="option"
              aria-selected={i === hi}
              className={o.id === sel ? "on" : undefined}
              onMouseEnter={() => setHi(i)}
              onMouseDown={(e) => { e.preventDefault(); choose(o); }}
            >
              {o.label}
              {o.sub && <small>{o.sub}</small>}
            </li>
          ))}
          {found.length === 0 && <li className="none" aria-disabled="true">{t("nothing_found")}</li>}
        </ul>
      )}
    </div>
  );
}

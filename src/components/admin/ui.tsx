"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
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

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">;

/** Native date picker that opens on any click, styled like the other fields. */
export function DateInput(props: InputProps) {
  return (
    <input
      {...props}
      type="date"
      onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* not allowed in this browser */ } props.onClick?.(e); }}
    />
  );
}

/** Time picker with 5-minute steps. */
export function TimeInput(props: InputProps) {
  return (
    <input
      step={300}
      {...props}
      type="time"
      onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* not allowed in this browser */ } props.onClick?.(e); }}
    />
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

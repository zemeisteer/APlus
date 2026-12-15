"use client";
import { useState } from "react";

const PREFIX = "+998 ";

/** The 9 local digits from anything typed or pasted (with or without 998). */
function localDigits(v: string): string {
  let d = (v || "").replace(/\D/g, "");
  if (d.startsWith("998") && d.length > 9) d = d.slice(3);
  return d.slice(0, 9);
}

/** +998 90 123 45 67 */
function format(d: string): string {
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return PREFIX + parts.join(" ");
}

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "defaultValue"> & {
  defaultValue?: string | null;
};

/**
 * Uzbek phone field: "+998" is always there, digits are grouped as you type,
 * and the field is marked wrong until all 9 digits are in.
 */
export function PhoneInput({ defaultValue, required, className, onBlur, ...rest }: Props) {
  const [d, setD] = useState(() => localDigits(defaultValue ?? ""));
  const [touched, setTouched] = useState(false);
  const bad = touched && (d.length > 0 || required) && d.length !== 9;
  return (
    <input
      {...rest}
      type="tel"
      inputMode="numeric"
      autoComplete={rest.autoComplete ?? "tel"}
      className={`${className ?? ""}${bad ? " is-bad" : ""}`.trim() || undefined}
      value={d || touched ? format(d) : ""}
      placeholder={rest.placeholder ?? "+998 90 123 45 67"}
      pattern={"\\+998 \\d{2} \\d{3} \\d{2} \\d{2}"}
      required={required}
      aria-invalid={bad || undefined}
      onFocus={(e) => { setTouched(true); rest.onFocus?.(e); }}
      onBlur={(e) => { if (!d) setTouched(false); onBlur?.(e); }}
      onChange={(e) => setD(localDigits(e.target.value.startsWith(PREFIX) ? e.target.value.slice(PREFIX.length) : e.target.value))}
      onKeyDown={(e) => {
        // Backspace right after a space removes the digit before it.
        if (e.key === "Backspace" && e.currentTarget.selectionStart === e.currentTarget.value.length) {
          e.preventDefault();
          setD((x) => x.slice(0, -1));
        }
        rest.onKeyDown?.(e);
      }}
    />
  );
}

"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { DateInput } from "./ui";

type Router = ReturnType<typeof useRouter>;

/** Re-runs the page with the form's current filters (client navigation, focus is kept, back to page 1). */
function go(form: HTMLFormElement | null, router: Router, path: string) {
  if (!form) return;
  const q = new URLSearchParams();
  new FormData(form).forEach((v, k) => { if (typeof v === "string" && v.trim() && k !== "page") q.set(k, v.trim()); });
  const s = q.toString();
  router.replace(s ? `${path}?${s}` : path, { scroll: false });
}

/** A <select> that applies its form as soon as the choice changes. */
export function AutoSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const router = useRouter();
  const path = usePathname();
  return <select {...props} onChange={(e) => go(e.currentTarget.form, router, path)} />;
}

/** Search field that filters while you type (no search button). */
export function LiveSearch(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const router = useRouter();
  const path = usePathname();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (
    <input
      {...props}
      type="search"
      autoComplete="off"
      onChange={(e) => {
        const form = e.currentTarget.form;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => go(form, router, path), 300);
      }}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); go(e.currentTarget.form, router, path); } }}
    />
  );
}

/** Date filter that applies its form when a day is picked. */
export function AutoDate(props: { name: string; defaultValue?: string; "aria-label"?: string }) {
  const router = useRouter();
  const path = usePathname();
  const box = useRef<HTMLSpanElement>(null);
  return (
    <span ref={box} style={{ display: "contents" }}>
      <DateInput
        {...props}
        onChange={() => setTimeout(() => go(box.current?.closest("form") ?? null, router, path), 0)}
      />
    </span>
  );
}

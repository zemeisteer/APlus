"use client";
import { useEffect, useState } from "react";
import { getT, type Locale } from "@/lib/i18n";

/** Client-side paging of a list already on the page. Resets to page 1 when the list changes. */
export function usePaged<T>(list: T[], size = 12) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(list.length / size));
  useEffect(() => { setPage(1); }, [list.length]);
  const p = Math.min(page, pages);
  return { rows: list.slice((p - 1) * size, p * size), page: p, pages, setPage, total: list.length, size };
}

/** « 1 2 … 9 » page links. Renders nothing for a single page. */
export function Pager({ page, pages, total, size, setPage, locale }: {
  page: number; pages: number; total: number; size: number; setPage: (n: number) => void; locale: Locale;
}) {
  const t = getT(locale);
  if (pages <= 1) return null;
  const nums: (number | "…")[] = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums.at(-1) !== "…") nums.push("…");
  }
  const from = (page - 1) * size + 1;
  return (
    <nav className="pager" aria-label={t("pg_nav")}>
      <span className="muted">{t("pg_of", from, Math.min(total, page * size), total)}</span>
      <div className="pager-b">
        <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} aria-label={t("pg_prev")}>‹</button>
        {nums.map((n, i) => n === "…"
          ? <span key={`e${i}`} className="pager-e">…</span>
          : <button key={n} type="button" aria-current={n === page ? "page" : undefined} onClick={() => setPage(n)}>{n}</button>)}
        <button type="button" disabled={page === pages} onClick={() => setPage(page + 1)} aria-label={t("pg_next")}>›</button>
      </div>
    </nav>
  );
}

/** Same look as <Pager> for server-rendered lists: plain links built by `href(n)`. */
export function PagerLinks({ page, pages, total, size, href, locale }: {
  page: number; pages: number; total: number; size: number; href: (n: number) => string; locale: Locale;
}) {
  const t = getT(locale);
  if (pages <= 1) return null;
  const nums: (number | "…")[] = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums.at(-1) !== "…") nums.push("…");
  }
  const from = (page - 1) * size + 1;
  return (
    <nav className="pager" aria-label={t("pg_nav")}>
      <span className="muted">{t("pg_of", from, Math.min(total, page * size), total)}</span>
      <div className="pager-b">
        {page > 1 ? <a href={href(page - 1)} aria-label={t("pg_prev")}>‹</a> : <span className="off">‹</span>}
        {nums.map((n, i) => n === "…"
          ? <span key={`e${i}`} className="pager-e">…</span>
          : <a key={n} href={href(n)} aria-current={n === page ? "page" : undefined}>{n}</a>)}
        {page < pages ? <a href={href(page + 1)} aria-label={t("pg_next")}>›</a> : <span className="off">›</span>}
      </div>
    </nav>
  );
}

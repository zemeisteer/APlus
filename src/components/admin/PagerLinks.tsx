import { getT, type Locale } from "@/lib/i18n";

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

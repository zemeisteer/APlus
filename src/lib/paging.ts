/** Slice a list for page `p` (1-based, from the URL). */
export function paginate<T>(list: T[], p: string | undefined, size = 20) {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(p)) || 1));
  return { rows: list.slice((page - 1) * size, page * size), page, pages, total: list.length, size };
}

/** Link to page `n` keeping the other search params. */
export function pageHref(path: string, sp: Record<string, string | undefined>, n: number): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (v && k !== "page") q.set(k, v);
  if (n > 1) q.set("page", String(n));
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

import "katex/dist/katex.min.css";
import katex from "katex";

/**
 * Text with math. Inline math goes between \( and \), display math between \[ and \].
 * Plain "$" stays a dollar sign, so prices like "$40" are safe.
 */
const RE = /\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]/g;

export function Rich({ text }: { text: string | null | undefined }) {
  const s = text ?? "";
  if (!s.includes("\\(") && !s.includes("\\[")) return <>{s}</>;
  const out: React.ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of s.matchAll(RE)) {
    if (m.index! > last) out.push(s.slice(last, m.index));
    const display = m[2] !== undefined;
    const html = katex.renderToString(display ? m[2] : m[1], { throwOnError: false, displayMode: display, output: "html" });
    out.push(<span key={i++} className={display ? "mathd" : "math"} dangerouslySetInnerHTML={{ __html: html }} />);
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return <>{out}</>;
}

export function QImage({ id, alt = "" }: { id: string | null | undefined; alt?: string }) {
  if (!id) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="qimg" src={`/api/assets/${id}`} alt={alt} loading="lazy" />;
}

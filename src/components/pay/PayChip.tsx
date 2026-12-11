import { getT, type Locale } from "@/lib/i18n";

export function PayChip({ s, locale }: { s: "PENDING" | "REVIEW" | "PAID" | "REJECTED" | "CANCELLED" | "REFUNDED"; locale: Locale }) {
  const cls = s === "PAID" ? "good" : s === "REVIEW" ? "warn" : s === "REJECTED" ? "bad" : "";
  return <span className={`chip ${cls}`}>{getT(locale)(`ps_${s}`)}</span>;
}

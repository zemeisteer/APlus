import { getT, type Locale } from "@/lib/i18n";
import type { ActStatus } from "@/lib/activity";

export function SttChip({ s, locale }: { s: ActStatus; locale: Locale }) {
  return <span className={`chip ${s === "active" ? "good" : s === "slip" ? "warn" : "bad"}`}>{getT(locale)(`stt_${s}`)}</span>;
}

export function AppChip({ s, locale }: { s: "NEW" | "CONTACTED" | "ENROLLED" | "DECLINED"; locale: Locale }) {
  const cls = s === "NEW" ? "warn" : s === "ENROLLED" ? "good" : s === "DECLINED" ? "bad" : "";
  return <span className={`chip ${cls}`}>{getT(locale)(`st_${s}`)}</span>;
}

export function agoText(a: number | null, locale: Locale) {
  const t = getT(locale);
  return a === null ? t("never") : a === 0 ? t("today") : t("d_ago", a);
}

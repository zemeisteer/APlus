import type { MetadataRoute } from "next";

// SITE_URL is read when the file is requested, not when the app is built.
export const dynamic = "force-dynamic";
import { LOCALES } from "@/lib/i18n";

const PAGES = ["", "/courses", "/teachers", "/results", "/apply", "/privacy"];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  return PAGES.map((p) => ({
    url: `${base}/uz${p}`,
    changeFrequency: "weekly" as const,
    priority: p === "" ? 1 : 0.7,
    alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `${base}/${l}${p}`])) },
  }));
}

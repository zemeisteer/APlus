import type { MetadataRoute } from "next";

// SITE_URL is read when the file is requested, not when the app is built.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/*/admin", "/*/cabinet", "/*/forgot"] },
    sitemap: `${base}/sitemap.xml`,
  };
}

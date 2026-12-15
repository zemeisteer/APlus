import type { NextConfig } from "next";

// Plain-http local runs (COOKIE_SECURE=false) must not be told to upgrade to https.
const https = process.env.COOKIE_SECURE !== "false";
const csp = ["object-src 'none'", "base-uri 'self'", "frame-ancestors 'self'", "form-action 'self'", ...(https ? ["upgrade-insecure-requests"] : [])].join("; ");

const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Content-Security-Policy", value: csp },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/client", "pg", "bcryptjs", "exceljs"],
  experimental: {
    // Question images, spreadsheet imports and PDFs for the AI question extractor go through server actions.
    serverActions: { bodySizeLimit: "25mb" },
  },
  async headers() {
    return [{ source: "/:path*", headers: security }];
  },
};

export default nextConfig;

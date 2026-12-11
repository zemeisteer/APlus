import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "pg", "bcryptjs"],
  experimental: {
    // Question images and CSV imports are sent through server actions.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;

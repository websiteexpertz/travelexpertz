import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfkit", "mongodb"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

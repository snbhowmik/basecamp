import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // up to 5 attachments of 5 MB each, plus multipart overhead; files are checked again in src/lib/files.ts
  experimental: { serverActions: { bodySizeLimit: "26mb" } },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;

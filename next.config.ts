import type { NextConfig } from "next";

// Static export. The only server code is the enquiry handler in /functions (Cloudflare Pages), reused by /api (Vercel).
// cacheComponents and partialPrefetching are not supported with output: 'export', so they stay off.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

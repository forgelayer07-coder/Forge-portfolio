import type { NextConfig } from "next";

// Static export for Cloudflare Pages. The only server code is the Pages Function in /functions.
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

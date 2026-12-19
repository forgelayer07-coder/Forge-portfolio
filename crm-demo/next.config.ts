import path from "node:path";
import type { NextConfig } from "next";

// Static export: the showcase CRM runs entirely in the browser (data lives in localStorage), so it can be
// hosted as plain files on Cloudflare Pages / any static host. No server code.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    // This app lives inside the website's repo (crm-demo/); without this Next picks the repo root's lockfile.
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

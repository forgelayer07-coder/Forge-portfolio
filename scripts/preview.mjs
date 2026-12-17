// Local preview of the static export in out/, no dependencies:  npm run start   (or: node scripts/preview.mjs [port] [--host])
// Close enough to Cloudflare Pages to check the site: folder index.html, 404.html, PNG OG images, and POST /api/*
// answering 503 "not_configured" like the enquiry function does before its keys are set.
// Binds to localhost only; add --host to open it to your Wi-Fi network (to check on a phone).
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { basename, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../out/", import.meta.url));
if (!existsSync(root)) {
  console.error("No out/ folder yet. Run `npm run build` first.");
  process.exit(1);
}
const args = process.argv.slice(2);
const port = Number(args.find((a) => /^\d+$/.test(a)) ?? 4173);
const host = args.includes("--host") ? "0.0.0.0" : "127.0.0.1";
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8", ".json": "application/json", ".xml": "application/xml", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff",
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname.startsWith("/api/")) {
    res.writeHead(503, { "content-type": "application/json" }).end('{"ok":false,"error":"not_configured"}');
    return;
  }
  let file = normalize(join(root, decodeURIComponent(url.pathname)));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  try {
    if ((await stat(file)).isDirectory()) file = join(file, "index.html");
    const body = await readFile(file);
    const type = basename(file) === "opengraph-image" ? "image/png" : (TYPES[extname(file)] ?? "application/octet-stream");
    res.writeHead(200, { "content-type": type, "cache-control": "no-cache" }).end(body);
  } catch {
    const body = await readFile(join(root, "404.html")).catch(() => "Not found");
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" }).end(body);
  }
}).listen(port, host, () => console.log(`ForgeLayer preview: http://localhost:${port}/`));

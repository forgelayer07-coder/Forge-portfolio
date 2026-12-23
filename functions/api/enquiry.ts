/**
 * Cloudflare Pages Function: POST /api/enquiry → one plain-text email through Resend. Nothing is stored.
 *
 * Environment (Pages → Settings → Variables and secrets):
 *   RESEND_API_KEY   secret, from resend.com
 *   ENQUIRY_TO       inbox that receives enquiries
 *   ENQUIRY_FROM     verified sender, e.g. "ForgeLayer website <web@your-domain>"
 *   ALLOWED_ORIGINS  optional, comma-separated (defaults to the site's own origin)
 * Until the three required values are set it answers 503 "not_configured" and the form offers WhatsApp/email.
 * Vercel uses the same handler through api/enquiry.ts.
 * Validation mirrors components/sections/ContactForm.tsx (same constants).
 */
import { ENQUIRY_INDUSTRIES, ENQUIRY_LIMITS, PHONE_RE } from "../../content/contact";

interface Env {
  RESEND_API_KEY?: string;
  ENQUIRY_TO?: string;
  ENQUIRY_FROM?: string;
  ALLOWED_ORIGINS?: string;
}

const MAX_BYTES = 10_000;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });

const str = (v: unknown, max = 4000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const oneLine = (v: string) => v.replace(/[\r\n]+/g, " ");
const within = (v: string, [min, max]: readonly [number, number]) => v.length >= min && v.length <= max;

export async function onRequest({ request, env }: { request: Request; env: Env }): Promise<Response> {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405, { Allow: "POST" });

  const self = new URL(request.url).origin;
  const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get("Origin");
  if (origin && origin !== self && !allowed.includes(origin)) return json({ ok: false, error: "forbidden" }, 403);
  if (!(request.headers.get("Content-Type") ?? "").includes("application/json")) return json({ ok: false, error: "unsupported_media_type" }, 415);

  const raw = await request.text();
  if (raw.length > MAX_BYTES) return json({ ok: false, error: "too_large" }, 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: "bad_json" }, 400);
  }
  if (!body || typeof body !== "object") return json({ ok: false, error: "bad_json" }, 400);

  // Honeypot: bots fill the hidden "website" field. Pretend success, send nothing.
  if (str(body.website)) return json({ ok: true });

  const f = {
    name: oneLine(str(body.name, 200)),
    company: oneLine(str(body.company, 200)),
    phone: str(body.phone, 40).replace(/[\s-]/g, ""),
    industry: str(body.industry, 80),
    message: str(body.message, 4000),
    page: oneLine(str(body.page, 200)) || "/",
  };
  const invalid = [
    !within(f.name, ENQUIRY_LIMITS.name) && "name",
    !within(f.company, ENQUIRY_LIMITS.company) && "company",
    !PHONE_RE.test(f.phone) && "phone",
    !ENQUIRY_INDUSTRIES.includes(f.industry) && "industry",
    !within(f.message, ENQUIRY_LIMITS.message) && "message",
  ].filter(Boolean);
  if (invalid.length) return json({ ok: false, error: "invalid", fields: invalid }, 422);

  if (!env.RESEND_API_KEY || !env.ENQUIRY_TO || !env.ENQUIRY_FROM) return json({ ok: false, error: "not_configured" }, 503);

  const text = [
    `Name: ${f.name}`,
    `Company: ${f.company}`,
    `Phone: ${f.phone}`,
    `Industry: ${f.industry}`,
    `Sent from: ${f.page}`,
    "",
    f.message,
  ].join("\n");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.ENQUIRY_FROM, to: env.ENQUIRY_TO.split(",").map((s) => s.trim()), subject: `Website enquiry: ${f.company} (${f.industry})`, text }),
  });
  if (!res.ok) return json({ ok: false, error: "send_failed" }, 502);
  return json({ ok: true });
}

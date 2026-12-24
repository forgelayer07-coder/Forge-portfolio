/**
 * Vercel Function: POST /api/enquiry. Same handler, rules and variables as the Cloudflare one
 * (functions/api/enquiry.ts); this file only passes Vercel's environment to it.
 *
 * Environment (Vercel → Project → Settings → Environment Variables): RESEND_API_KEY, ENQUIRY_TO, ENQUIRY_FROM,
 * optional ALLOWED_ORIGINS. Redeploy after changing them.
 */
import { onRequest } from "../functions/api/enquiry";

/** The site's own addresses, which Vercel provides without the scheme. */
const ownOrigins = () =>
  [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL].filter(Boolean).map((host) => `https://${host}`);

const handle = (request: Request) =>
  onRequest({
    request,
    env: {
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      ENQUIRY_TO: process.env.ENQUIRY_TO,
      ENQUIRY_FROM: process.env.ENQUIRY_FROM,
      ALLOWED_ORIGINS: [process.env.ALLOWED_ORIGINS, ...ownOrigins()].filter(Boolean).join(","),
    },
  });

export const GET = handle;
export const POST = handle;

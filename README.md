# ForgeLayer website

Marketing site for ForgeLayer ("Your business, connected."): homepage with 10 sections, 6 solution pages, the demo lab, a case-study page per demo, contact and privacy. Built from the v3 build plan and the approved HTML prototype (both kept outside this repo).

**Stack:** Next.js 16 (App Router, static export) · React 19 · TypeScript · Tailwind v4 (tokens only) · GSAP + ScrollTrigger · Lenis · three.js with React Three Fiber and drei · Cloudflare Pages (+ one Pages Function for the enquiry form).

## Run it

Needs Node 20.19+, 22.13+ or 24+ (ESLint 10 requires it; `.nvmrc` pins 22, which hosts resolve to the latest 22.x).

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # static site in out/ (the postbuild step fixes a Windows-only Next export quirk)
npm run start        # preview out/ at http://localhost:4173 (add -- --host to check on a phone on the same Wi-Fi)
npm run typecheck && npm run lint
```

## Motion tiers

A head script picks a tier before first paint; everything reads it from `lib/useTier.ts`.

| Tier | Who | What runs |
|---|---|---|
| **Full** | desktop, fine pointer, WebGL2 | Lenis, pinned scroll scenes (hero 180vh, Connected 200vh, How we build 200vh), WebGL hero engine, hover tilt and magnetic buttons |
| **Lite** | phones and tablets | No pins. Sections play once on entry. GSAP, Lenis and three.js are never downloaded |
| **Calm** | `prefers-reduced-motion` | Final states, no motion |

QA override: add `?tier=full`, `?tier=lite` or `?tier=calm` to any URL (it is remembered); `?tier=auto` clears it.

## Where things live

```
app/                      routes: /, /solutions/[slug], /work/[slug], /demos, /contact, /privacy, sitemap, robots, OG images
content/                  every word on the site (solutions, industries, demos, team, contact, engine modules)
components/sections/      homepage sections (server-rendered markup)
components/sections/motion/  small client controllers that animate that markup (effects only)
components/scenes/        the three visuals: HeroEngineSlot, IndustryEngineSlot, PlateStackSlot
components/three/         shared WebGL canvas (Stage), hero view, procedural engine (engineKit.ts)
lib/                      tiers, motion maths, gear maths, scroll state, SEO helpers, lazy GSAP
styles/                   site.css (ported from the prototype) + scenes / pages / chrome
functions/api/enquiry.ts  enquiry handler: validates and emails enquiries via Resend (Cloudflare Pages Function)
api/enquiry.ts            the same handler as a Vercel Function
```

## Demo app (`crm-demo/`): CRM + ERP

The interactive demo that Demos A, B and C link to is a separate Next.js app in `crm-demo/`, with its own
`package.json`, checks and README. It runs entirely in the visitor's browser on fictional data, so it
deploys as plain static files. The website's own build, lint and type-check ignore that folder.

Deploy it as a **second project** on the same host, from this same repo:

| Setting | Value |
|---|---|
| Root directory | `crm-demo` |
| Build command | `npm run build` |
| Output folder | `out` (Vercel detects it) |
| Environment variable | `NEXT_PUBLIC_WEBSITE_URL` = this website's address ("Back to website") |

Then set `NEXT_PUBLIC_DEMO_URL` on **this website's** project to the demo's address and redeploy.
That one setting switches on all three demo buttons: A opens the CRM, B opens the stores and C the shop
floor (both in the live site model, `?view=ops`). `?industry=<slug>` opens the demo in a given industry,
using the same slugs as `content/industries.ts` (e.g. `/?industry=healthcare`).

## 3D notes (for the 3D/animation teammate)

- **One WebGL context.** `components/three/Stage.tsx` is a fixed, transparent canvas behind the page (Full tier only, loaded when the browser is idle). A section adds 3D by rendering a drei `<View>` inside its box; the view draws there through a scissor and is skipped when off screen. Put the camera and lights inside each View.
- **One loop.** The canvas runs `frameloop="never"` and is advanced from `gsap.ticker` after Lenis, so 3D and DOM never drift.
- **State, not React.** Sections write plain values into `lib/scroll-state.ts` (`hero.progress`, `build.progress`, `industry.index`, `pointer`); `useFrame` reads them. Nothing re-renders per frame.
- **Gear rules** live in `lib/gear.ts` (module 0.1, 36T core, 12T/18T modules, one drive angle, `meshPhase`). The hero engine is procedural: no model files.
- **Posters first.** Every 3D box shows a server-rendered poster (CSS-3D rig, SVG engine, CSS plate stack), so there is no layout shift. The hero poster fades out when the WebGL engine draws its first frame, and comes back if WebGL fails.
- **Stacking.** Anything that should sit *behind* a 3D view must not paint an opaque background over its box (see `styles/scenes.css`).
- Today only the **hero** is WebGL. The Industries engine (SVG) and the plate stack (CSS 3D) are ported from the prototype and driven by the same state, so either can be swapped for a `<View>` without touching the sections.

## Deploy (Cloudflare Pages)

1. Build command `npm run build`, output directory `out`, Node 22.
2. Variables for the enquiry form (Settings → Variables and secrets): `RESEND_API_KEY` (secret), `ENQUIRY_TO`, `ENQUIRY_FROM` (a sender on a domain verified in Resend), optional `ALLOWED_ORIGINS`. Until these are set, the form explains that it couldn't send and offers WhatsApp and email.
3. `public/_headers` sets security headers (CSP, HSTS, frame-deny), long-cache static assets and the PNG type for OG images.
4. CI (`.github/workflows/ci.yml`): type-check, lint, build and mobile Lighthouse; performance below 90 fails.

### Other hosts

The output is plain static files, so any static host works: build command `npm run build`, output folder `out`.

| Host | Notes |
|---|---|
| Cloudflare Pages | Recommended in the plan. Uses `public/_headers`, and the enquiry form works through `functions/api/enquiry.ts`. |
| Netlify | Also reads `public/_headers`. The enquiry function is Cloudflare-only: port it to a Netlify Function at `/api/enquiry`, or the form falls back to WhatsApp and email. |
| Vercel | The live site runs here. Detects the static export. The enquiry form works through `api/enquiry.ts` (same handler and variables as Cloudflare; redeploy after setting them). `vercel.json` sets the PNG type for OG images; the security headers in `public/_headers` are not applied on Vercel yet. |
| GitHub Pages | Static files only: no custom headers, no form endpoint. If served from `username.github.io/<repo>`, set `basePath` in `next.config.ts`. |

## Push to GitHub

```bash
git init -b main
git add .
git commit -m "ForgeLayer website"
git remote add origin git@github.com:<org>/<repo>.git
git push -u origin main
```

The plan's setup: a private repository, `main` protected, work on feature branches, and the host building a preview link for every pull request. `.gitignore` already keeps `node_modules`, `.next` and `out` out of the repository.

## Before launch

Placeholders still in the code, mostly in `content/site.ts`:

- [ ] Domain: `site.url` is the Vercel address; change it when the site gets its own domain (canonicals, sitemap and OG URLs use it)
- [x] WhatsApp number, phone and email set (+91 99948 43229, forgelayer07@gmail.com); `contactIsPlaceholder` is `false`, so they appear in the JSON-LD
- [ ] Booking link (`bookingUrl`, now `/contact/`)
- [ ] Demo URL: set `NEXT_PUBLIC_DEMO_URL` on the host to the deployed demo app (see "Demo app" above). The buttons of Demos A, B and C switch from "Ask for an early look" to "Open demo as guest" automatically.
- [ ] Team: names, photos and LinkedIn links in `content/team.ts`
- [ ] Privacy and terms (`app/privacy/page.tsx`): draft, have it reviewed
- [ ] Resend domain verification and the three variables above; send a test enquiry
- [ ] Google Search Console, Cloudflare Web Analytics, Google Business Profile
- [ ] Check WhatsApp / LinkedIn link previews for home and one solution page

## Known gaps against the plan

- First-load JavaScript on phones is about **166 KB gzipped** against the plan's 150 KB target. GSAP, Lenis and three.js are already Full-only; most of the remainder is the React 19 + Next 16 runtime (~125 KB).
- Industries engine and plate stack are SVG/CSS (not WebGL) for now, see 3D notes.
- Split headings are split on the server (no GSAP SplitText), so they work without JavaScript.
- Solution pages use text feature cards; the plan's feature screenshots come once the demos exist.

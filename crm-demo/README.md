# ForgeLayer CRM: interactive showcase

The CRM demo that the ForgeLayer website links to (planned address: `demo.forgelayer.in`).
It is a working CRM: every button does something, and the rules are enforced. It runs entirely in the
visitor's browser with fictional data, so it needs no server or database, and every visitor gets
their own copy that they can reset at any time.

One core serves all 8 industries from the website. Each industry is a **Blueprint** (configuration,
not code): its words, stages, sources, products, terms and sample customers.

| Industry | Demo company | Words it uses |
|---|---|---|
| Manufacturing (default) | Orbitek Automation | Enquiry · Opportunity · Quotation · Customer |
| Trading and distribution | Brightway Electricals | |
| Services | Nimbus Digital | |
| Retail | Saffron Home | |
| Healthcare and clinics | Medilane Clinic | Patient enquiry · Care plan · Estimate · Client |
| Education and schools | Greenfield School | |
| Construction | Stonecrest Infra | Project · Estimate · Client · Work items |
| Logistics | Swiftline Freight | |

## Run it

Node 22.13 or newer (see `.nvmrc`).

```bash
npm install
npm run dev          # http://localhost:3001 (live reload)

npm run build        # static site in out/
npm run start        # serves out/ at http://localhost:4174
npm run start -- --host   # also reachable from a phone on the same Wi-Fi
```

Checks (all must pass before merging):

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

## What to try (the 2-minute tour)

1. Pick an industry on the first screen. The whole app takes on its words and stages.
2. **New enquiry** → **Try a sample message**: the pasted WhatsApp message fills 10 fields, spots that
   the customer already exists, and shows who the enquiry will be assigned to and why.
3. **Pipeline**: drag a card. Each column shows whether the move is allowed while you drag; a blocked
   move explains the rule and how to fix it.
4. **Approvals**: approve the 9% discount (the manager's limit is 12%), open the quotation and
   **Issue** it. It gets its number (QT/26-27/…), the opportunity moves to Proposal by itself, and a
   follow-up call is planned.
5. Open the opportunity and click **Won**: the quotation is marked accepted, open follow-ups are
   cancelled, and the dashboard numbers update. **Undo** works for 6 seconds.
6. Bottom-left **Acting as**: switch to a sales executive (5% limit) or sales operations (products
   only) and see the permissions change. **Audit log** shows every change.

Shortcuts: `Ctrl+K` search and commands · `N` new enquiry · `G` then `D/T/E/P/Q/A/C/R` to jump · `?` list.

## Architecture

```
app/          Routes only (Next.js App Router, static export). Each page renders one view.
components/
  shell/      App frame: sidebar, top bar, command palette (Ctrl+K)
  views/      One file per screen: Dashboard, Today, Leads, Pipeline, Quotes, QuoteEditor, …
  features/   Shared business UI: deal and customer drawers, dialogs, smart capture, onboarding
  charts/     SVG/HTML charts with tooltips and screen-reader tables
  ui/         Design-system primitives: Button, Badge, Card, Field, Overlay, Toaster
store/        crm.ts: the data (persisted to localStorage) + dispatch/undo · ui.ts: dialogs, toasts, clock
domain/       Pure TypeScript, no React. All business rules live here and are unit-tested.
lib/          Hooks, motion presets, theme, helpers
```

The dependency direction is one-way: `app → components → store → domain`. The domain never imports
React or the store, so the rules can move to a real backend later unchanged.

### The four core ideas

| Idea | In the code | What it gives |
|---|---|---|
| **Thread** | `Deal` + its activities, promises, quotes | One record from first enquiry to won/lost, no lost hand-offs |
| **Promise** | `Commitment` (ours / theirs, due date, kept or broken) | Every commitment has an owner and a deadline |
| **Ledger** | `Fact[]`, append-only (`domain/commands.ts`) | Full audit trail; undo adds an entry, it never deletes one |
| **Blueprint** | `domain/blueprints.ts` | New industry = new configuration, zero code changes |

### How a change happens

Every action is a **command** (`domain/commands.ts`): a pure function that receives the data, the
acting user, the clock and the blueprint, and returns either `Done` (with ledger facts) or a
`Problem` explaining what blocked it and how to fix it. The UI never edits data directly.

- Stage rules: `domain/stages.ts` (e.g. *Won needs an issued quotation*).
- Roles and discount limits: `domain/policy.ts`, checked inside commands, not just by hiding buttons.
- Quotation maths: `domain/quote.ts` and `domain/money.ts`. Money is integer paise; GST is
  CGST + SGST within the seller's state and IGST across states; amounts in words in lakh/crore.
- Approvals are pinned to a fingerprint of the quotation, so editing it after approval asks again.
- Smart capture: `domain/capture.ts` reads a pasted message (names, phone, email, city,
  quantities, budget in lakh/crore) and checks for existing customers.
- Sample data: `domain/seed.ts`, generated from a fixed seed and shifted to today's date when a
  visitor returns, so the demo never looks stale.

### Adding an industry

1. Add a `Blueprint` to `domain/blueprints.ts` and its id to `INDUSTRY_ORDER` (plus its icon in
   `lib/icons.tsx`).
2. Run `npm test`. The tests generate every industry and check its sample data and smart capture.
   No other file should need to change.

## Deploy

The build is plain static files in `out/`, so any static host works (Cloudflare Pages, Netlify,
Vercel, GitHub Pages).

| Setting | Value |
|---|---|
| Root directory | `crm-demo` (this app lives inside the website's repo) |
| Build command | `npm run build` |
| Output folder | `out` |
| Node version | 22 |
| Environment variable | `NEXT_PUBLIC_WEBSITE_URL` = the website's address for "Back to website" (defaults to forge-portfolio-one.vercel.app) |

### Linking from the website

Link the website's demo buttons to the demo's address. To open a specific industry, add
`?industry=<id>`, e.g. `https://demo.forgelayer.in/?industry=healthcare`.

Ids: `manufacturing`, `trading`, `services`, `retail`, `healthcare`, `education`, `construction`,
`logistics`.

On a first visit the link sets up that industry. For a returning visitor it switches straight away if
they haven't changed anything; if they have, it asks before replacing their changes.

## Demo data and privacy

- Every company, person, phone number and email is fictional. Phone numbers are masked and
  email addresses end in `.example`.
- Data stays in the visitor's browser (`localStorage` key `forgelayer-crm`). Nothing is sent anywhere.
- **Settings → Demo data → Reset demo** restores the starting data; **Pick another industry**
  switches industry.
- Not real integrations: **Print / PDF** uses the browser's print dialog, and **WhatsApp** opens a
  share link with the quotation summary. Email sending is not part of the demo.

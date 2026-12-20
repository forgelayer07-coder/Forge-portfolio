# ForgeLayer: CRM + ERP interactive showcase

The demo that the ForgeLayer website links to (planned address: `demo.forgelayer.in`): a working CRM
and, for businesses that move goods, the operations (ERP) behind it, from a won deal to a paid invoice.
Every button does something and the rules are enforced. It runs entirely in the visitor's browser with
fictional data, so it needs no server or database, and every visitor gets their own copy that they can
reset at any time.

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

## Operations (ERP)

Manufacturing runs every module; trading and retail run the warehouse modules (they buy and resell,
so there is no shop floor or QC); services, healthcare, education, construction and logistics run on
the CRM alone. Same rule as the CRM: an industry's operations are one object in `domain/erp/config.ts`.

| Module | Route | What it does |
|---|---|---|
| Overview | `/operations` | KPIs, each role's work for today, orders in flight by where they are |
| Sales orders | `/orders` | Every order with its tracker: Confirmed → Material → Production → Quality → Invoiced & dispatched → In transit → Delivered → Paid |
| Stores | `/inventory` | On hand, reserved, QC hold, the stock ledger, corrections |
| Purchase | `/purchase` | What to buy (netted against orders and jobs), POs with approval, goods received |
| Shop floor | `/production` | Work-order board (drag or menu), stations with stack lights, operator mode for tablets |
| Quality | `/quality` | Inspection queue and checklists; pass, rework or scrap |
| Dispatch | `/dispatch` | Pack, dispatch with the GST invoice and e-way bill, follow the truck (`?ship=SH-…`) |
| Billing | `/billing` | Invoices, payments, ageing, Tally export |

**Two views, one data model** (UI plan v2): every operations page has an **Operations View** (the site
model with live data on it) and a **Workspace** (dense tables and forms). Press `V` to switch.

### The operations tour (5 minutes)

Use **Acting as** (bottom left) to become each person; each one's **Today** shows their work.

1. As the sales manager, open an opportunity in Negotiation and click **Won**: the sales order opens
   in the same step (the toast links to it), with work orders planned and shortages flagged.
2. Press `V` on any operations page: the 3D site (phones get the site plan). Machines turn only while
   a work order is running at them; racks fill with stock; trucks sit at the bay or move along the road.
3. **Priya (director)**: approve the purchase order above the ₹2 L limit and the stock correction.
4. **Murugan (store keeper)**: receive the late delivery: the waiting job becomes ready to start.
5. **Vijay (production)**: start the job (material is issued), record each station, or use operator mode.
6. **Lakshmi (QC)**: inspect. A failed check can never pass; send it back for rework instead.
7. **Murugan** packs; **Deepa (accounts)** dispatches: the invoice and e-way bill are raised as the
   goods leave. Follow the truck, confirm delivery, record the payment, export to Tally.
8. Try the rules: dispatch the Greenleaf order (credit hold), receive more than was ordered, start a
   job without material. Each refusal says why and offers the fix.

Deep links: `?open=SO-2041` (any document by number), `?item=RM-ACB`, `?view=ops|work`,
`/dispatch/?ship=SH-2041-1`. Shortcuts: `G` then `O/S/F/X/B` for overview, stores, floor, dispatch, billing.

## Architecture

```
app/          Routes only (Next.js App Router, static export). Each page renders one view.
components/
  shell/      App frame: sidebar, top bar, command palette (Ctrl+K)
  views/      One file per screen: Dashboard, Today, Leads, Pipeline, Quotes, QuoteEditor, …
  features/   Shared business UI: deal and customer drawers, dialogs, smart capture, onboarding
  charts/     SVG/HTML charts with tooltips and screen-reader tables
  ui/         Design-system primitives: Button, Badge, Card, Field, Overlay, Toaster
store/        crm.ts: the data (persisted to localStorage) + dispatch/undo · ui.ts: dialogs, toasts, view, clock
domain/       Pure TypeScript, no React. All business rules live here and are unit-tested.
  erp/        Operations: types, config (blueprints), stock, docs, billing, policy, commands,
              selectors (read model, incl. the 3D bindings), reactions, seed (the simulated history)
  platform.ts Composition root: wires CRM + operations, owns workspace creation and upgrades
lib/          Hooks, motion presets, theme, helpers
components/ops/            Shared operations UI (tracker, stock bar, KPI strip, tasks) and the Operations View
components/ops/site/       Site model: layout (metres), SitePlan (SVG stills), Site3D (three.js, lazy chunk)
components/views/erp/      One file per operations screen
components/features/erp/   Operations drawers (?open=, ?item=) and dialogs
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

### Operations engineering rules

- **Stock is never stored.** On hand is the sum of the stock ledger (`Movement[]`); every movement
  names its document. Allocation (what's reserved, short, free) is computed like an MRP netting run,
  in need-date order, and cached per data version.
- **Documents have explicit states**; commands check them. Invoices are raised at dispatch (GST:
  before the goods move) and can't be undone. QC is independent: only the QC inspector decides.
- **Limits and holds are rules, not hidden buttons**: purchase approval above the limit, credit hold
  for customers more than 30 days overdue, no over-receipt, no negative stock.
- **Modules talk through reactions** (`domain/erp/reactions.ts`): a won deal opens its sales order in
  the same unit of work; reopening a deal whose order has started is refused (vetoed), so the CRM and
  operations can never disagree.
- **The sample history is simulated**, not hand-written (`domain/erp/seed.ts`): a virtual team runs the
  business day by day with the same commands. Tests check that it never breaks a rule and that every
  queue has work in it on every day of the week.
- **3D follows the data** (UI plan v2 principle 1): every moving thing in the site model is a selector
  in `domain/erp/selectors.ts`. Rendering tiers: high, standard and stills (phones, coarse pointers,
  Save-Data, ≤ 4 GB devices, no WebGL 2); reduced motion turns movement off. Frames render on demand;
  a 20 fps ticker runs only while a machine is turning. The model is grey-box until the 3D artist's
  assets arrive (decisions D2/D3 in the plan).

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
- Data stays in the visitor's browser (`localStorage` key `forgelayer-crm`, version 2). Nothing is sent
  anywhere. A workspace saved by the CRM-only version is upgraded on load: the visitor's CRM work is
  kept and the operations history is simulated alongside it.
- Vehicle tracking (GPS checkpoints), e-way bill numbers and the Tally file are simulations and are
  labelled "Simulated". Vehicles carry sample plates.
- **Settings → Demo data → Reset demo** restores the starting data; **Pick another industry**
  switches industry.
- Not real integrations: **Print / PDF** uses the browser's print dialog, and **WhatsApp** opens a
  share link with the quotation summary. Email sending is not part of the demo.

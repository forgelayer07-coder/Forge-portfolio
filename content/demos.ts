import { site } from "./site";

/**
 * Demo lab (plan): three concept demos on one shared sample database, so a deal won in A becomes an order
 * in B and a work order in C. Demos are separate apps on demo.<our-domain> with fictional data that resets
 * nightly, a guest login and a 5-step guided tour; each has a case-study page at /work/<slug>/.
 * Labelled "Concept demo" until we have real, authorised customer examples.
 */
export type DemoSlug = "crm-pipeline" | "inventory-orders" | "production-tracking";

export interface Demo {
  slug: DemoSlug;
  letter: "A" | "B" | "C";
  title: string;
  status: { label: string; live: boolean };
  flagship?: boolean;
  /** Workflow a visitor clicks through */
  flow: readonly string[];
  /** One line per flow step, for the case-study page */
  steps: readonly string[];
  /** "Management sees ..." */
  sees: string;
  /** Guided tour / case study (described, never a made-up percentage) */
  problem: string;
  automates: string;
  replaces: string;
  /** Solution page that links here */
  solution: string;
  /** PLACEHOLDER until the demo apps are deployed */
  url: string;
}

export const DEMOS: readonly Demo[] = [
  {
    slug: "crm-pipeline",
    letter: "A",
    title: "CRM and sales pipeline",
    status: { label: "Live at launch", live: true },
    flow: ["Enquiry", "Lead stage", "Follow-up", "Quotation", "Won"],
    steps: [
      "Log an enquiry from a call, WhatsApp, email or the website.",
      "Move it through your stages: new, quote sent, negotiation.",
      "Set a follow-up. It shows up for the right person on the due date.",
      "Build a quotation from the price list and send it as a PDF.",
      "Mark it won. It becomes an order in Demo B.",
    ],
    sees: "pipeline value by stage, follow-ups due and conversion. Works for any industry.",
    problem: "Enquiries come in by phone, WhatsApp and email. Follow-ups live in a diary, quotes in a folder, and nobody knows what the pipeline is worth.",
    automates: "Follow-up reminders, quotation numbering, the order created from a won deal, and the pipeline totals.",
    replaces: "The enquiry diary, the follow-up list kept in someone's head, and the weekly sales call to ask what is pending.",
    solution: "crm",
    // The CRM demo app serves the whole demo from its root; visitors pick their industry there.
    url: `${site.demoBaseUrl}/`,
  },
  {
    slug: "inventory-orders",
    letter: "B",
    title: "Inventory and orders",
    status: { label: "Live at launch", live: true },
    flow: ["Catalogue", "Stock check", "Purchase order", "Goods receipt", "Order fulfilled"],
    steps: [
      "Keep items with units, prices and reorder levels in one catalogue.",
      "Check live stock across godowns before you promise a date.",
      "Raise a purchase order when stock runs low, with approval.",
      "Receive goods against the order. Stock updates itself.",
      "Dispatch the order. Stock and the invoice follow.",
    ],
    sees: "stock value, low stock and pending orders.",
    problem: "Stock lives in several spreadsheets. Orders are promised on stock that is not there, and purchase happens too late.",
    automates: "Low-stock flags, purchase order numbering, stock updates on every receipt and dispatch, and pending-order lists.",
    replaces: "The stock register, the closing-balance spreadsheet and phone calls to the godown.",
    solution: "erp",
    // the same demo app as Demo A: opens the stores on the live site model (Operations View)
    url: `${site.demoBaseUrl}/inventory/?view=ops`,
  },
  {
    slug: "production-tracking",
    letter: "C",
    title: "Production tracking",
    status: { label: "Live at launch", live: true },
    flagship: true,
    flow: ["Work order", "Material check", "Work centre", "Stage updates", "Quality check", "Finished goods"],
    steps: [
      "A won order becomes a work order with its bill of materials.",
      "See material shortages before the job starts.",
      "Assign the job to a machine or work centre.",
      "Operators update stages from the shop floor, on a phone.",
      "Record checks and rejections at each stage.",
      "Completed jobs move to finished stock, ready for dispatch.",
    ],
    sees: "jobs by status, late jobs and output today.",
    problem: "Jobs are tracked on a whiteboard and in WhatsApp groups. Nobody can say which order is late until the customer calls.",
    automates: "Material requirements from the bill of materials, job status from stage updates, late-job flags and finished-goods stock.",
    replaces: "The production whiteboard, the shift register and the end-of-day call to the supervisor.",
    solution: "erp",
    // the shop floor needs a manufacturer, so the link picks that industry
    url: `${site.demoBaseUrl}/production/?industry=manufacturing&view=ops`,
  },
];

export const demoBySlug = (slug: string) => DEMOS.find((d) => d.slug === slug);

/** Demo A preview (fictional companies and sample data only). */
export const PIPELINE_PREVIEW = {
  kpis: [
    { label: "Open leads", value: 24, decimals: 0 },
    { label: "Pipeline", value: 38.6, decimals: 1, prefix: "₹", suffix: "L" },
    { label: "Follow-ups today", value: 6, decimals: 0, late: true },
  ],
  columns: [
    { title: "New", cards: [
      { name: "Bluebird Retail", need: "POS and stock", value: "₹2.4L" },
      { name: "Cedar Clinics", need: "Appointments", value: "₹1.6L" },
      { name: "Evergreen School", need: "Fee module", value: "₹1.2L" },
    ] },
    { title: "Quote sent", cards: [
      { name: "Acme Castings", need: "Job tracking", value: "₹4.8L" },
      { name: "Delta Logistics", need: "Trip app", value: "₹3.1L" },
    ] },
    { title: "Negotiation", cards: [{ name: "Fernhill Traders", need: "Godown stock", value: "₹2.9L", due: "Follow up today" }] },
    { title: "Won", cards: [{ name: "Granite Builders", need: "Site material", value: "₹5.5L", won: true }] },
  ],
} as const;

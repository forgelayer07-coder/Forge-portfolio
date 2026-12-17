/**
 * Eight industries (plan table). Manufacturing, Trading and Services carry an `engine` variant: they
 * reconfigure the 3D engine (gear labels, Operations gear 12T → 18T where the workflow is heavier, and the
 * lime workflow line through the modules). The other five are "Configured on request" (cards only).
 */
export interface IndustryEngine {
  /** The six gear labels in this industry's words (ring order, see content/engine.ts) */
  labels: readonly string[];
  /** Teeth on the Operations gear (ring slot 3) */
  opsTeeth: 12 | 18;
  /** Module indices the workflow line visits, in order */
  workflow: readonly number[];
}

export interface Industry {
  slug: string;
  name: string;
  line: string;
  /** The six module cards in this industry's words (ring order) */
  modules: readonly string[];
  /** Typical workflow chips */
  flow: readonly string[];
  /** Present = worked example that reconfigures the engine */
  engine?: IndustryEngine;
}

/** Gear labels before an industry is chosen (and for "Configured on request" industries, dimmed). */
export const DEFAULT_ENGINE_LABELS = ["Sales", "Purchase", "Inventory", "Operations", "Finance", "Analytics"] as const;

export const INDUSTRIES: readonly Industry[] = [
  {
    slug: "manufacturing",
    name: "Manufacturing",
    line: "Jobs, machines and material, tracked from order to dispatch.",
    modules: ["Orders and quotes", "Purchase and GRN", "Raw material and finished stock", "Work orders and BOM", "Job costing and billing", "Output, delays and quality"],
    flow: ["Sales order", "Work order", "Material issue", "Production", "Dispatch"],
    engine: { labels: ["Orders", "Purchase", "Stores", "Production", "Billing", "Output"], opsTeeth: 18, workflow: [0, 1, 2, 3, 4] },
  },
  {
    slug: "trading",
    name: "Trading and distribution",
    line: "Orders, stock and credit across customers and godowns.",
    modules: ["Orders and price lists", "Supplier orders", "Multi-godown stock", "Dispatch and delivery", "Credit limits and collections", "Margins and outstanding"],
    flow: ["Enquiry", "Quotation", "Order", "Dispatch", "Collection"],
    engine: { labels: ["Orders", "Buying", "Godowns", "Dispatch", "Credit", "Margins"], opsTeeth: 12, workflow: [0, 2, 3, 4, 5] },
  },
  {
    slug: "services",
    name: "Services",
    line: "Projects, time and invoices that finally match.",
    modules: ["Leads and proposals", "Vendor bills", "Assets", "Projects and timesheets", "Invoicing", "Team utilisation"],
    flow: ["Lead", "Proposal", "Project", "Timesheet", "Invoice"],
    engine: { labels: ["Leads", "Vendors", "Assets", "Projects", "Invoicing", "Utilisation"], opsTeeth: 18, workflow: [0, 3, 4, 5] },
  },
  {
    slug: "retail",
    name: "Retail",
    line: "Billing and stock across branches, in one view.",
    modules: ["Counter billing", "Replenishment", "Branch stock", "Stock transfers", "Day close", "Branch sales"],
    flow: ["Stock in", "Transfer", "Billing", "Day close", "Reorder"],
  },
  {
    slug: "healthcare",
    name: "Healthcare and clinics",
    line: "Appointments, records and billing without paper files.",
    modules: ["Appointments", "Pharmacy purchase", "Medicine stock", "Patient visits", "Billing and insurance", "Daily census"],
    flow: ["Booking", "Check-in", "Consultation", "Pharmacy", "Billing"],
  },
  {
    slug: "education",
    name: "Education and schools",
    line: "Admissions, fees and attendance, visible to staff and parents.",
    modules: ["Admissions", "Purchases", "Books and assets", "Classes and attendance", "Fee collection", "Dues and attendance"],
    flow: ["Enquiry", "Admission", "Fee plan", "Attendance", "Report card"],
  },
  {
    slug: "construction",
    name: "Construction",
    line: "Sites, material and contractor bills under control.",
    modules: ["Projects and BOQ", "Site purchase", "Site material", "Progress tracking", "Contractor bills", "Cost against budget"],
    flow: ["BOQ", "Indent", "Site receipt", "Progress", "Running bill"],
  },
  {
    slug: "logistics",
    name: "Logistics",
    line: "Trips, vehicles and proof of delivery in real time.",
    modules: ["Bookings", "Fuel and spares", "Spares stock", "Trips and vehicles", "Freight billing", "Trip profitability"],
    flow: ["Booking", "Trip plan", "Loading", "Proof of delivery", "Freight bill"],
  },
];

export const industryBySlug = (slug: string) => INDUSTRIES.find((i) => i.slug === slug);

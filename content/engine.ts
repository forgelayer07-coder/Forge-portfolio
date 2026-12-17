import type { IconName } from "./icons";

/**
 * One source for the six core modules (plan: content/engine.ts). The hero gears, the Connected cards,
 * the Industries cards and the plate-1 blocks all read this, so labels never drift apart.
 * Array order = ring order: slot 0 at the top, then clockwise.
 */
export type ModuleKey = "sales" | "purchase" | "inventory" | "operations" | "finance" | "analytics";

export interface CoreModule {
  key: ModuleKey;
  /** Gear tag + card title */
  label: string;
  /** Short gear label used by the Industries engine before an industry relabels it */
  short: string;
  icon: IconName;
  /** What it covers (plan module table) */
  covers: string;
  /** Connected section: before (amber) → after (lime), and the hover explanation */
  was: string;
  now: string;
  why: string;
}

export const MODULES: readonly CoreModule[] = [
  { key: "sales", label: "CRM & Sales", short: "Sales", icon: "m_sales", covers: "Customers, enquiries, quotations, orders", was: "Diaries and inboxes", now: "Live pipeline", why: "A won deal becomes an order everyone can see." },
  { key: "purchase", label: "Purchase", short: "Purchase", icon: "m_purchase", covers: "Suppliers, purchase requests, approvals, POs", was: "Approvals on WhatsApp", now: "Tracked approvals", why: "Approved once, and the purchase order goes out." },
  { key: "inventory", label: "Inventory", short: "Inventory", icon: "m_inventory", covers: "Items, stock levels, receipts, issues, branches", was: "Excel stock sheet", now: "Real-time stock", why: "Every receipt and issue updates one stock count." },
  { key: "operations", label: "Operations", short: "Operations", icon: "m_operations", covers: "The industry's own workflow: production, appointments, trips, projects", was: "Paper registers", now: "Live job status", why: "Orders become jobs, trips or visits with live status." },
  { key: "finance", label: "Finance", short: "Finance", icon: "m_finance", covers: "Invoices, payments, receivables, GST", was: "End-of-day calls", now: "Invoices from orders", why: "Invoices come straight from delivered orders." },
  { key: "analytics", label: "Analytics", short: "Analytics", icon: "m_analytics", covers: "Reports and dashboards across all modules", was: "Reports by hand", now: "One live dashboard", why: "Sales, stock and money in one live view." },
];

export const moduleByKey = (k: ModuleKey) => MODULES.find((m) => m.key === k)!;

/** The core gear / hub. */
export const CORE = {
  label: "One database",
  line: "Shared customers, items, orders and money",
  /** Industries engine core tag */
  industryTag: "Same core",
} as const;

/** Engine build constants (plan "gear rules"; 3D world units). */
export const ENGINE = {
  module: 0.1,
  coreTeeth: 36,
  moduleTeeth: 12,
  heavyTeeth: 18,
  /** Exploded depth per module gear, along its axle (prototype px ÷ 74: [72,128,94,150,80,114]). */
  lift: [0.97, 1.73, 1.27, 2.03, 1.08, 1.54],
  /** Outward spread while exploded (prototype 30px ÷ 74). */
  spread: 0.4,
} as const;

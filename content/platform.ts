/** How we build: three layers (left-hand steps) and the three hexagon plates (right-hand visual). */
export const LAYERS = [
  { title: "Core modules", text: "CRM & Sales, Purchase, Inventory, Operations, Finance and Analytics. Built once, tested, shared by every client." },
  { title: "Configuration", text: "The same core in your industry’s words: your fields, approvals, numbering, print formats and dashboards." },
  { title: "Custom extensions", text: "Only where your business needs them: client-specific modules, Tally, WhatsApp and payment links, or your own SaaS product." },
] as const;

/** Plate contents. Plate 1 = the six core modules (content/engine.ts MODULES). */
export const PLATES = {
  configuration: ["Fields", "Approvals", "Numbering", "Dashboards", "Print formats", "Alerts"],
  custom: { wide: "Your unique process", blocks: ["Tally", "WhatsApp", "Payments"] },
} as const;

export const PLATFORM_FINAL = "Faster than building from scratch. A better fit than a package. And you own it.";

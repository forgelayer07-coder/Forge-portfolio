/**
 * Operations (ERP) data model. Pure data, no React.
 *
 * Same four ideas as the CRM, extended past the won deal:
 *  - Thread:    a sales order keeps the deal it came from, so the customer's story runs enquiry → order → cash.
 *  - Ledger:    stock is never a stored number. On-hand = the sum of stock movements, and every movement names the
 *               document that caused it (GRN, work order, inspection, shipment, adjustment).
 *  - Rules:     documents move through explicit states; each command checks its rules and explains a refusal.
 *  - Blueprint: which modules an industry uses, its items, recipes (BOMs), routes and suppliers are data.
 *
 * Stored: the facts of each document. Derived: summary states (order stage, stock free, invoice overdue), so a summary
 * can never disagree with its documents.
 *
 * Naming rule (load-bearing): every date field ends in "At" (or is called "at"), and no other number does. The demo
 * shifts all dates forward for returning visitors by that rule (see rebase in seed.ts).
 */
import type { Id, Millis, Paise, QuoteLine } from "../types";

/** Godowns (stock locations). MS = main stores, FG = finished goods, QC = quality hold, RJ = rework and scrap. */
export type GodownId = "MS" | "FG" | "QC" | "RJ";

export interface Godown {
  id: GodownId;
  name: string;
  /** What the location is for, shown under its name */
  purpose: string;
}

/**
 * make     = manufactured here from a bill of materials (finished goods)
 * buy      = bought ready and resold (traded goods)
 * material = raw material or component, consumed by work orders
 * service  = not stocked (licences, installation, maintenance)
 */
export type ItemKind = "make" | "buy" | "material" | "service";

export interface Item {
  id: Id;
  code: string;
  name: string;
  kind: ItemKind;
  category: string;
  unit: string;
  /** The CRM product this item sells as, so a won quotation maps line by line to the order */
  productId: Id | null;
  /** Standard cost per unit, used for stock value and work-in-progress */
  cost: Paise;
  /** Minimum stock to keep on hand (reorder point). 0 = not stocked. */
  reorderLevel: number;
  /** Usual order quantity (a supplier pack or economic batch) */
  reorderQty: number;
  /** Preferred supplier (buy and material items) */
  supplierId: Id | null;
  /** Supplier lead time in days */
  leadDays: number;
  hsn: string;
  gst: number;
}

export interface BomLine {
  itemId: Id;
  qty: number;
}

/** Bill of materials + routing for a manufactured item. */
export interface Bom {
  itemId: Id;
  /** Route name in the blueprint (decides the stations and the QC checklist) */
  route: string;
  components: BomLine[];
  /** Stations the item passes through, in order */
  routing: string[];
  /** Typical working days per station (used to plan dates; the shop floor records actual times) */
  days: number[];
}

export interface Supplier {
  id: Id;
  name: string;
  city: string;
  state: string;
  gstin: string;
  /** What they supply, e.g. "Switchgear, capacitors" */
  supplies: string;
  contact: string;
  phone: string;
  email: string;
  leadDays: number;
}

export type MoveKind =
  | "opening" // opening balance when the demo starts
  | "receipt" // goods received against a PO (GRN)
  | "issue" // material issued to a work order
  | "output" // finished units off the line, into QC hold
  | "transfer" // between godowns (QC pass → FG, QC fail → rework / scrap)
  | "rework" // units taken back to the line for rework
  | "dispatch" // shipped to the customer
  | "adjust"; // approved stock adjustment (count difference, damage)

/** One line of the stock ledger. Signed quantity: + in, − out. Append-only. */
export interface Movement {
  id: Id;
  at: Millis;
  itemId: Id;
  godown: GodownId;
  qty: number;
  kind: MoveKind;
  /** Number of the document that caused it: GRN-5012, WO-3014, QC-6008, SH-2031-1, ADJ-804 */
  ref: string;
  docId: Id;
  by: Id | "system" | "automation";
}

// ---------------------------------------------------------------- sales orders

export interface SoLine extends QuoteLine {
  itemId: Id;
}

export interface Release {
  by: Id;
  at: Millis;
  reason: string;
}

export interface SalesOrder {
  id: Id;
  /** SO-2041 */
  number: string;
  /** The won deal (thread) this order came from; null for a direct repeat order */
  dealId: Id | null;
  quoteId: Id | null;
  accountId: Id;
  /** Salesperson who owns the customer relationship */
  ownerId: Id;
  /** How the order arrived: "Won opportunity #1042" or "Repeat PO by email" */
  source: string;
  /** The customer's own purchase order number */
  customerPo: string;
  lines: SoLine[];
  placeOfSupply: string;
  shipTo: string;
  /** Advance percent and credit days agreed for this order */
  advancePct: number;
  creditDays: number;
  /** Delivery date promised to the customer */
  promisedAt: Millis;
  createdAt: Millis;
  status: "open" | "cancelled";
  cancelledReason: string | null;
  /** Accounts released this order from a credit hold */
  release: Release | null;
}

// ---------------------------------------------------------------- production

export interface WoStage {
  name: string;
  /** Planned working days at this station */
  days: number;
  doneAt: Millis | null;
  by: Id | null;
}

export type WoStatus = "planned" | "in_progress" | "qc" | "done" | "cancelled";

export interface WorkOrder {
  id: Id;
  /** WO-3014 */
  number: string;
  itemId: Id;
  qty: number;
  soId: Id | null;
  soLineId: Id | null;
  status: WoStatus;
  /** Routing copied when planned, so later routing edits never rewrite a running job (version pinning) */
  stages: WoStage[];
  /** Index of the current stage while in progress */
  stage: number;
  plannedStartAt: Millis;
  dueAt: Millis;
  startedAt: Millis | null;
  finishedAt: Millis | null;
  /** Times this batch came back from QC for rework */
  reworks: number;
  /** Units scrapped at QC (the batch then needs a replacement work order) */
  scrapped: number;
  createdAt: Millis;
}

export interface Check {
  name: string;
  spec: string;
  result: "pass" | "fail" | null;
  reading: string;
}

export interface Inspection {
  id: Id;
  /** QC-6008 */
  number: string;
  woId: Id;
  itemId: Id;
  qty: number;
  status: "pending" | "passed" | "rejected";
  checks: Check[];
  /** What happened to a rejected batch */
  action: "rework" | "scrap" | null;
  note: string;
  createdAt: Millis;
  decidedAt: Millis | null;
  inspectorId: Id | null;
}

// ---------------------------------------------------------------- purchase

export interface PoLine {
  id: Id;
  itemId: Id;
  qty: number;
  rate: Paise;
  gst: number;
}

export interface PoApproval {
  requestedBy: Id;
  requestedAt: Millis;
  status: "pending" | "approved" | "rejected";
  approverId: Id | null;
  decidedAt: Millis | null;
  comment: string;
}

export interface PurchaseOrder {
  id: Id;
  /** PO-4021 */
  number: string;
  supplierId: Id;
  lines: PoLine[];
  /** awaiting = needs the director's approval; open = sent, receiving; closed = fully received */
  status: "awaiting" | "open" | "closed" | "cancelled" | "rejected";
  approval: PoApproval | null;
  /** Why it was raised: "Shortage for WO-3014" or "Below reorder level" */
  reason: string;
  createdBy: Id;
  createdAt: Millis;
  expectedAt: Millis;
}

export interface GrnLine {
  poLineId: Id;
  itemId: Id;
  qty: number;
}

export interface Grn {
  id: Id;
  /** GRN-5012 */
  number: string;
  poId: Id;
  supplierId: Id;
  lines: GrnLine[];
  /** Supplier's invoice / delivery challan number */
  supplierDoc: string;
  receivedAt: Millis;
  by: Id;
}

export interface Adjustment {
  id: Id;
  /** ADJ-804 */
  number: string;
  itemId: Id;
  godown: GodownId;
  /** Signed: −2 = two units short on the count */
  qty: number;
  reason: string;
  status: "pending" | "approved" | "rejected";
  requestedBy: Id;
  requestedAt: Millis;
  decidedBy: Id | null;
  decidedAt: Millis | null;
  comment: string;
}

// ---------------------------------------------------------------- dispatch and billing

export interface ShipmentLine {
  soLineId: Id;
  itemId: Id;
  qty: number;
  /** Godown the goods leave from; null for a service line billed with the shipment */
  godown: GodownId | null;
}

export interface Checkpoint {
  place: string;
  /** When the (simulated) tracker reported it; null = not reached yet */
  at: Millis | null;
}

export interface Shipment {
  id: Id;
  /** SH-2041-1 (order number + shipment count) */
  number: string;
  soId: Id;
  lines: ShipmentLine[];
  /** goods travel by truck; service = billed services only, nothing to carry */
  mode: "goods" | "service";
  status: "packed" | "dispatched" | "delivered";
  packedAt: Millis;
  packedBy: Id;
  dispatchedAt: Millis | null;
  dispatchedBy: Id | null;
  vehicle: string;
  driver: string;
  /** Simulated e-way bill number; required when the consignment is above ₹50,000 */
  ewayBill: string | null;
  invoiceId: Id | null;
  checkpoints: Checkpoint[];
  deliveredAt: Millis | null;
  /** Who signed the proof of delivery */
  receivedBy: string;
}

export interface Invoice {
  id: Id;
  /** INV/26-27/0142, numbered per financial year */
  number: string;
  soId: Id;
  shipmentId: Id;
  accountId: Id;
  lines: SoLine[];
  placeOfSupply: string;
  issuedAt: Millis;
  dueAt: Millis;
  ewayBill: string | null;
  /** When it was sent to Tally (simulated export) */
  exportedAt: Millis | null;
}

export type PayMode = "NEFT" | "RTGS" | "UPI" | "Cheque";

export interface Allocation {
  invoiceId: Id;
  amount: Paise;
  at: Millis;
}

/** Money received from a customer. An advance has no allocations until an invoice is raised. */
export interface Receipt {
  id: Id;
  /** RCT-7012 */
  number: string;
  accountId: Id;
  soId: Id | null;
  amount: Paise;
  mode: PayMode;
  /** Bank reference (UTR / cheque number), simulated */
  ref: string;
  receivedAt: Millis;
  by: Id;
  allocations: Allocation[];
}

export interface ErpSeq {
  so: number;
  wo: number;
  po: number;
  grn: number;
  qc: number;
  rct: number;
  adj: number;
  /** Invoice numbers restart every Indian financial year (invFy, e.g. "26-27") */
  inv: number;
  invFy: string;
}

export interface ErpData {
  godowns: Godown[];
  items: Item[];
  boms: Bom[];
  suppliers: Supplier[];
  movements: Movement[];
  salesOrders: SalesOrder[];
  workOrders: WorkOrder[];
  inspections: Inspection[];
  purchaseOrders: PurchaseOrder[];
  grns: Grn[];
  adjustments: Adjustment[];
  shipments: Shipment[];
  invoices: Invoice[];
  receipts: Receipt[];
  seq: ErpSeq;
}

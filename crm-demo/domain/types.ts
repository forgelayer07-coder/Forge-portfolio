/**
 * Core domain model. Pure data, no React.
 *
 * The CRM is built on four ideas:
 *  - Thread:     one Deal record follows a customer from the first enquiry to won / lost. No lead "conversion".
 *  - Promise:    every commitment (ours or the customer's) has an owner, a due date and a kept / broken result.
 *  - Ledger:     every change appends a Fact. Facts are never edited, so history and audit come for free.
 *  - Blueprint:  industry configuration as data (words, stages, catalogue). New industry = new blueprint, no new code.
 *
 * Money is always integer paise (₹1 = 100 paise). Dates are epoch milliseconds; keys that hold a date end in "At".
 */

import type { ErpData } from "./erp/types";

export type Id = string;
/** Integer paise. Never a float rupee amount. */
export type Paise = number;
/** Epoch milliseconds. */
export type Millis = number;

/** Sales roles (CRM) and operations roles (ERP). The director ("owner") spans both. */
export type Role = "owner" | "manager" | "exec" | "ops" | "store" | "purchase" | "production" | "qc" | "accounts";

export interface User {
  id: Id;
  name: string;
  first: string;
  initials: string;
  role: Role;
  title: string;
  /** Categorical colour slot (0-5) used for avatars and per-person charts. Follows the person, never their rank. */
  hue: number;
}

export type IndustryId =
  | "manufacturing"
  | "trading"
  | "services"
  | "retail"
  | "healthcare"
  | "education"
  | "construction"
  | "logistics";

export interface Account {
  id: Id;
  name: string;
  /** Industry segment of the customer, e.g. "Textiles", or "Family" for a person account */
  segment: string;
  city: string;
  state: string;
  kind: "company" | "person";
  ownerId: Id;
  createdAt: Millis;
}

export interface Contact {
  id: Id;
  accountId: Id;
  name: string;
  title: string;
  phone: string;
  email: string;
  primary: boolean;
}

export interface Product {
  id: Id;
  code: string;
  name: string;
  category: string;
  unit: string;
  price: Paise;
  /** GST rate in percent (0, 5, 12, 18, 28) */
  gst: number;
  /** HSN code for goods, SAC code for services */
  hsn: string;
  active: boolean;
}

/** Fixed stage ids. Each blueprint only renames them. */
export type StageId = "new" | "contacted" | "qualified" | "analysis" | "proposal" | "negotiation" | "won" | "lost";

export interface StageChange {
  stage: StageId;
  at: Millis;
  by: Id | "automation";
}

export interface Qualification {
  need: string;
  budget: Paise | null;
  timeline: string;
  decisionMaker: string;
}

/** The Thread: one record from enquiry to outcome. */
export interface Deal {
  id: Id;
  /** Human reference number, shown as #1042 */
  ref: number;
  title: string;
  accountId: Id;
  contactId: Id;
  ownerId: Id;
  stage: StageId;
  /** Expected value before GST */
  value: Paise;
  source: string;
  requirement: string;
  qualification: Qualification;
  /** Why this owner was chosen (assignment is always explained) */
  assignedReason: string;
  createdAt: Millis;
  stageEnteredAt: Millis;
  lastActivityAt: Millis;
  expectedCloseAt: Millis;
  closedAt: Millis | null;
  lostReason: string | null;
  history: StageChange[];
  /** Optimistic-concurrency revision, bumped on every write */
  rev: number;
}

export type ActivityType = "call" | "meeting" | "visit" | "email" | "whatsapp" | "note" | "task";

export interface Activity {
  id: Id;
  dealId: Id | null;
  accountId: Id;
  type: ActivityType;
  subject: string;
  notes: string;
  ownerId: Id;
  createdAt: Millis;
  /** Planned time for a follow-up; null for something logged after the fact */
  dueAt: Millis | null;
  doneAt: Millis | null;
}

export type PromiseDirection = "ours" | "theirs";
export type PromiseStatus = "open" | "kept" | "broken";

/** A commitment made by us to the customer, or by the customer to us. ("Promise" is a JS global, hence the name.) */
export interface Commitment {
  id: Id;
  dealId: Id;
  accountId: Id;
  direction: PromiseDirection;
  text: string;
  ownerId: Id;
  createdAt: Millis;
  dueAt: Millis;
  status: PromiseStatus;
  closedAt: Millis | null;
}

export interface QuoteLine {
  id: Id;
  productId: Id;
  name: string;
  hsn: string;
  unit: string;
  qty: number;
  price: Paise;
  discountPct: number;
  gst: number;
}

export type QuoteStatus = "draft" | "issued" | "accepted" | "declined" | "superseded";

export interface Approval {
  status: "pending" | "approved" | "rejected";
  requestedBy: Id;
  requestedAt: Millis;
  note: string;
  /** Effective discount the request was raised for */
  discountPct: number;
  /** Content fingerprint the decision applies to. Any later edit makes the approval stale. */
  hash: string;
  approverId: Id | null;
  decidedAt: Millis | null;
  comment: string;
}

export interface Quote {
  id: Id;
  dealId: Id;
  accountId: Id;
  version: number;
  /** Assigned only when issued, e.g. QT/26-27/0041. Drafts have none. */
  number: string | null;
  status: QuoteStatus;
  lines: QuoteLine[];
  /** State of the place of supply: same state as the seller = CGST + SGST, other state = IGST */
  placeOfSupply: string;
  terms: string;
  validUntilAt: Millis;
  createdBy: Id;
  createdAt: Millis;
  updatedAt: Millis;
  issuedAt: Millis | null;
  approval: Approval | null;
}

export type FactKind =
  | "workspace.created"
  | "deal.created"
  | "deal.assigned"
  | "deal.stage"
  | "deal.updated"
  | "deal.qualified"
  | "deal.won"
  | "deal.lost"
  | "deal.reopened"
  | "activity.logged"
  | "activity.planned"
  | "activity.done"
  | "activity.rescheduled"
  | "promise.added"
  | "promise.kept"
  | "promise.broken"
  | "quote.created"
  | "quote.updated"
  | "quote.approval_requested"
  | "quote.approved"
  | "quote.rejected"
  | "quote.issued"
  | "quote.revised"
  | "product.updated"
  // operations (ERP): one ledger for the whole business
  | "so.created"
  | "so.cancelled"
  | "so.hold_released"
  | "wo.planned"
  | "wo.started"
  | "wo.stage"
  | "wo.completed"
  | "wo.rework"
  | "wo.cancelled"
  | "qc.created"
  | "qc.passed"
  | "qc.rejected"
  | "po.created"
  | "po.approval_requested"
  | "po.approved"
  | "po.rejected"
  | "po.cancelled"
  | "grn.received"
  | "stock.adjust_requested"
  | "stock.adjusted"
  | "stock.adjust_rejected"
  | "ship.packed"
  | "ship.dispatched"
  | "ship.checkpoint"
  | "ship.delivered"
  | "invoice.issued"
  | "invoice.exported"
  | "payment.received"
  | "payment.applied"
  | "undo";

/** Ledger entry. Append-only. */
export interface Fact {
  id: Id;
  at: Millis;
  actorId: Id | "automation" | "system";
  kind: FactKind;
  entity:
    | "workspace" | "deal" | "activity" | "promise" | "quote" | "product"
    | "so" | "wo" | "qc" | "po" | "grn" | "stock" | "shipment" | "invoice" | "payment";
  entityId: Id;
  dealId: Id | null;
  summary: string;
}

export interface Workspace {
  industry: IndustryId;
  company: string;
  city: string;
  state: string;
  /** Moves forward with date-shifting so the demo always looks current */
  anchorAt: Millis;
  /** Counters. quote restarts every Indian financial year (quoteFy, e.g. "26-27"). */
  seq: { deal: number; quote: number; quoteFy: string; id: number };
}

export interface CrmData {
  /** 2: operations (ERP) added. Older saved workspaces are migrated on load. */
  version: 2;
  workspace: Workspace;
  users: User[];
  accounts: Account[];
  contacts: Contact[];
  products: Product[];
  deals: Deal[];
  activities: Activity[];
  commitments: Commitment[];
  quotes: Quote[];
  facts: Fact[];
  /** Operations (ERP) data. null for industries whose blueprint has no operations modules. */
  erp: ErpData | null;
}

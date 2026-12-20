/**
 * Operations read model: everything the screens, the Today list and the 3D site show is derived here from the
 * documents and the stock ledger. Nothing in this file changes data.
 *
 * The 3D view follows the same rule as the screens: a machine runs because a work order is in progress at its station,
 * a rack fills because stock is on hand, a truck moves because its shipment reached a checkpoint. Each of those
 * bindings is a selector below, so it is tested like any other business rule.
 */
import { DAY, HOUR, ago, endOfDay, fmtDate, relDay, startOfDay } from "../dates";
import { inr } from "../money";
import type { UiIntent } from "../policy";
import type { QuoteTotals } from "../quote";
import type { Account, CrmData, Id, Millis, Paise, Role, User } from "../types";
import { invoiceStatus, unapplied } from "./billing";
import { creditHold, packable } from "./commands";
import { erpOf } from "./config";
import { docTotals, poTotals, poValue, transitHours } from "./docs";
import { allocate, dispatchedQty, materialCheck, packedQty, purchaseSuggestions, receivedQty, type MaterialNeed, type Suggestion } from "./stock";
import type {
  Adjustment, Checkpoint, ErpData, GodownId, Grn, Inspection, Invoice, Item, Movement, PurchaseOrder, SalesOrder, Shipment, ShipmentLine,
  Supplier, WorkOrder,
} from "./types";

/** Status colours, shared by the screens and the 3D labels (hold = QC hold, waiting for inspection) */
export type OpsTone = "neutral" | "info" | "ok" | "warn" | "danger" | "accent" | "hold";

const sum = <T,>(xs: readonly T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
const plural = (n: number, w: string, many = `${w}s`) => `${n} ${n === 1 ? w : many}`;
const joinList = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** Results cached per data version: immer hands out a new object on every change, so identity is the version. */
function memo<K extends object, V>(fn: (k: K) => V): (k: K) => V {
  const cache = new WeakMap<K, V>();
  return (k) => {
    if (cache.has(k)) return cache.get(k)!;
    const v = fn(k);
    cache.set(k, v);
    return v;
  };
}

// ---------------------------------------------------------------- lookups

const indexOf = memo(<T extends { id: Id }>(xs: T[]) => new Map<Id, T>(xs.map((x) => [x.id, x]))) as <T extends { id: Id }>(xs: T[]) => Map<Id, T>;

export const itemOf = (erp: ErpData, id: Id): Item | undefined => indexOf(erp.items).get(id);
export const soOf = (erp: ErpData, id: Id | null | undefined): SalesOrder | undefined => (id ? indexOf(erp.salesOrders).get(id) : undefined);
export const woOf = (erp: ErpData, id: Id): WorkOrder | undefined => indexOf(erp.workOrders).get(id);
export const poOf = (erp: ErpData, id: Id): PurchaseOrder | undefined => indexOf(erp.purchaseOrders).get(id);
export const shipmentOf = (erp: ErpData, id: Id): Shipment | undefined => indexOf(erp.shipments).get(id);
export const invoiceOf = (erp: ErpData, id: Id): Invoice | undefined => indexOf(erp.invoices).get(id);
export const inspectionOf = (erp: ErpData, id: Id): Inspection | undefined => indexOf(erp.inspections).get(id);
export const adjustmentOf = (erp: ErpData, id: Id): Adjustment | undefined => indexOf(erp.adjustments).get(id);
export const supplierOf = (erp: ErpData, id: Id | null | undefined): Supplier | undefined => (id ? indexOf(erp.suppliers).get(id) : undefined);
const accountOf = (d: CrmData, id: Id) => indexOf(d.accounts).get(id);

/** Operations data, or null for industries that run on the CRM alone */
export const erpOfData = (d: CrmData): ErpData | null => d.erp;

// ---------------------------------------------------------------- documents by number (deep links: ?open=SO-2041)

export type DocKind = "so" | "wo" | "po" | "grn" | "qc" | "shipment" | "invoice" | "receipt" | "adjustment";
export interface DocRef {
  kind: DocKind;
  id: Id;
  number: string;
}

const PREFIX: [string, DocKind, (e: ErpData) => { id: Id; number: string }[]][] = [
  ["SO-", "so", (e) => e.salesOrders],
  ["WO-", "wo", (e) => e.workOrders],
  ["PO-", "po", (e) => e.purchaseOrders],
  ["GRN-", "grn", (e) => e.grns],
  ["QC-", "qc", (e) => e.inspections],
  ["SH-", "shipment", (e) => e.shipments],
  ["INV/", "invoice", (e) => e.invoices],
  ["RCT-", "receipt", (e) => e.receipts],
  ["ADJ-", "adjustment", (e) => e.adjustments],
];

/** Find a document by its number, whatever its type (numbers are unique by prefix) */
export function findDoc(erp: ErpData, number: string): DocRef | null {
  const n = number.trim().toUpperCase();
  for (const [prefix, kind, list] of PREFIX) {
    if (!n.startsWith(prefix)) continue;
    const x = list(erp).find((d) => d.number.toUpperCase() === n);
    return x ? { kind, id: x.id, number: x.number } : null;
  }
  return null;
}

// ---------------------------------------------------------------- stock

export type StockStatus = "ok" | "low" | "short" | "out";
export const STOCK_STATUS: Record<StockStatus, { label: string; tone: OpsTone }> = {
  ok: { label: "In stock", tone: "ok" },
  low: { label: "Low", tone: "warn" },
  short: { label: "Short", tone: "danger" },
  out: { label: "Out of stock", tone: "neutral" },
};

export interface StockRow {
  item: Item;
  byGodown: Record<GodownId, number>;
  /** On hand where it's picked from: main stores, or finished goods for made items */
  available: number;
  /** Not reserved for any order or job */
  free: number;
  /** Reserved for open orders and planned jobs */
  reserved: number;
  /** Off the line, waiting for inspection */
  qcHold: number;
  rejected: number;
  demand: number;
  short: number;
  onOrder: number;
  inProduction: number;
  /** At standard cost, excluding rejected units */
  value: Paise;
  status: StockStatus;
  shortFor: string[];
}

export const stockRows = memo((erp: ErpData): StockRow[] => {
  const run = allocate(erp);
  return erp.items
    .filter((i) => i.kind !== "service")
    .map((item) => {
      const p = run.positions.get(item.id)!;
      const b = p.byGodown;
      const status: StockStatus = p.short > 0 ? "short" : p.available <= 0 ? "out" : item.reorderLevel > 0 && p.free < item.reorderLevel ? "low" : "ok";
      return {
        item, byGodown: b, available: p.available, free: p.free, reserved: Math.min(p.allocated, p.available), qcHold: b.QC, rejected: b.RJ,
        demand: p.demand, short: p.short, onOrder: p.onOrder, inProduction: p.inProduction, value: (b.MS + b.FG + b.QC) * item.cost, status,
        shortFor: p.shortFor,
      };
    });
});

export const stockRowOf = (erp: ErpData, itemId: Id) => stockRows(erp).find((r) => r.item.id === itemId);

export interface LedgerRow {
  mv: Movement;
  /** Balance in the movement's godown after it */
  balance: number;
}

/** The item's stock ledger, newest first, with the running balance per godown */
export function itemLedger(erp: ErpData, itemId: Id): LedgerRow[] {
  const bal: Record<GodownId, number> = { MS: 0, FG: 0, QC: 0, RJ: 0 };
  const rows = erp.movements
    .filter((m) => m.itemId === itemId)
    .sort((a, b) => a.at - b.at)
    .map((mv) => {
      bal[mv.godown] += mv.qty;
      return { mv, balance: bal[mv.godown] };
    });
  return rows.reverse();
}

/** Rack fill for the stores zone: on hand against a nominal bay capacity, 0..1 */
export function rackFill(erp: ErpData): { item: Item; fill: number; status: StockStatus }[] {
  return stockRows(erp)
    .filter((r) => r.item.kind !== "make")
    .map((r) => {
      const capacity = Math.max(r.item.reorderLevel * 3, r.item.reorderQty * 2, r.available, 1);
      return { item: r.item, fill: Math.min(1, r.available / capacity), status: r.status };
    });
}

// ---------------------------------------------------------------- orders

export type StepKey = "confirmed" | "material" | "production" | "quality" | "dispatched" | "transit" | "delivered" | "paid";
export type StepState = "done" | "current" | "blocked" | "todo";
export interface Step {
  key: StepKey;
  label: string;
  state: StepState;
  detail: string;
}

export interface NextAction {
  label: string;
  /** Who does it (null: anyone, e.g. a simulated GPS update) */
  role: Role | null;
  intent: UiIntent;
}

export interface OrderView {
  so: SalesOrder;
  account: Account | undefined;
  total: QuoteTotals;
  steps: Step[];
  current: Step | null;
  progress: number;
  status: { label: string; tone: OpsTone };
  late: boolean;
  lateDays: number;
  next: NextAction | null;
  goods: { ordered: number; ready: number; packed: number; dispatched: number; delivered: number };
  makes: boolean;
  workOrders: WorkOrder[];
  shipments: Shipment[];
  invoices: Invoice[];
  billed: Paise;
  paid: Paise;
  outstanding: Paise;
  /** Money received on the order, not yet matched to an invoice */
  advance: Paise;
  advanceDue: Paise;
  hold: ReturnType<typeof creditHold>;
}

const deliveredQty = (erp: ErpData, soLineId: Id) =>
  sum(erp.shipments.filter((s) => s.status === "delivered"), (s) => sum(s.lines.filter((l) => l.soLineId === soLineId && l.godown), (l) => l.qty));
const billedServiceQty = (erp: ErpData, soLineId: Id) =>
  sum(erp.shipments.filter((s) => s.status !== "packed"), (s) => sum(s.lines.filter((l) => l.soLineId === soLineId && !l.godown), (l) => l.qty));

export function orderView(data: CrmData, so: SalesOrder, now: Millis): OrderView {
  const erp = data.erp!;
  const seller = data.workspace.state;
  const cfg = erpOf(data.workspace.industry);
  const kindOf = (id: Id) => itemOf(erp, id)?.kind;
  const run = allocate(erp);
  const goods = so.lines.filter((l) => kindOf(l.itemId) !== "service");
  const services = so.lines.filter((l) => kindOf(l.itemId) === "service");
  const makes = so.lines.some((l) => kindOf(l.itemId) === "make");
  const wos = erp.workOrders.filter((w) => w.soId === so.id && w.status !== "cancelled");
  const shipments = erp.shipments.filter((s) => s.soId === so.id).sort((a, b) => a.packedAt - b.packedAt);
  const invoices = erp.invoices.filter((i) => i.soId === so.id).sort((a, b) => a.issuedAt - b.issuedAt);
  const total = docTotals(so, seller);

  const g = {
    ordered: sum(goods, (l) => l.qty),
    ready: sum(goods, (l) => run.byKey.get(`so:${l.id}`) ?? 0),
    packed: sum(goods, (l) => packedQty(erp, l.id)),
    dispatched: sum(goods, (l) => dispatchedQty(erp, l.id)),
    delivered: sum(goods, (l) => deliveredQty(erp, l.id)),
  };
  const servicesBilled = services.every((l) => billedServiceQty(erp, l.id) >= l.qty);
  const allBilled = g.dispatched >= g.ordered && servicesBilled;
  const statuses = invoices.map((inv) => ({ inv, s: invoiceStatus(erp, inv, seller, now) }));
  const billed = sum(statuses, (x) => x.s.totals.grand);
  const paid = sum(statuses, (x) => x.s.paid);
  const advance = sum(erp.receipts.filter((r) => r.soId === so.id), unapplied);
  const advanceDue = so.advancePct > 0 ? Math.max(0, Math.round((total.grand * so.advancePct) / 100) - advance - paid) : 0;
  const hold = cfg && so.status === "open" ? creditHold(erp, cfg, seller, so, now) : null;
  const packedShip = shipments.find((s) => s.status === "packed");
  const onRoad = shipments.filter((s) => s.status === "dispatched");

  // material: every job's material reserved, every bought line covered
  const planned = wos.filter((w) => w.status === "planned");
  const shortJobs = planned.map((w) => ({ w, check: materialCheck(erp, w.id) })).filter((x) => !x.check.ready);
  const buyShort = goods.filter((l) => kindOf(l.itemId) !== "make" && (run.byKey.get(`so:${l.id}`) ?? 0) + packedQty(erp, l.id) + dispatchedQty(erp, l.id) < l.qty);
  const shortIds = [...new Set([...shortJobs.flatMap((x) => x.check.needs.filter((n) => n.short > 0).map((n) => n.itemId)), ...buyShort.map((l) => l.itemId)])];
  const coveringPo = (itemIds: Id[]) =>
    erp.purchaseOrders
      .filter((p) => (p.status === "open" || p.status === "awaiting") && p.lines.some((l) => itemIds.includes(l.itemId) && l.qty > receivedQty(erp, l.id)))
      .sort((a, b) => a.expectedAt - b.expectedAt)[0];
  const po = shortIds.length ? coveringPo(shortIds) : undefined;
  const poWord = (p: PurchaseOrder) => (p.status === "awaiting" ? `${p.number} awaiting approval` : `${p.number} due ${relDay(p.expectedAt, now).toLowerCase()}`);
  const shortNames = shortIds.map((id) => itemOf(erp, id)!.name);

  const inProg = wos.filter((w) => w.status === "in_progress");
  const atQc = wos.filter((w) => w.status === "qc");
  const pendingInsp = (w: WorkOrder) => erp.inspections.find((i) => i.woId === w.id && i.status === "pending");
  const packableNow = so.status === "open" && !packedShip ? packable(erp, so.id) : [];
  const lastReached = (s: Shipment) => [...s.checkpoints].reverse().find((c) => c.at !== null) ?? null;
  const arrived = (s: Shipment) => s.checkpoints.length > 0 && s.checkpoints.every((c) => c.at !== null);
  const overdue = statuses.filter((x) => x.s.key === "overdue").sort((a, b) => b.s.daysOver - a.s.daysOver);
  const city = accountOf(data, so.accountId)?.city ?? "the customer";

  type Raw = { key: StepKey; label: string; done: boolean; blocked?: boolean; detail: string };
  const raw: Raw[] = [{ key: "confirmed", label: "Confirmed", done: true, detail: `${so.number} · ${fmtDate(so.createdAt)}` }];
  if (goods.length) {
    raw.push({
      key: "material", label: makes ? "Material" : "Stock", done: shortIds.length === 0, blocked: shortIds.length > 0,
      detail: shortIds.length ? `Short: ${joinList(shortNames)}${po ? ` · ${poWord(po)}` : " · not ordered yet"}` : makes ? "Material reserved for every job" : "Stock reserved",
    });
  }
  if (makes) {
    raw.push({
      key: "production", label: "Production", done: planned.length === 0 && inProg.length === 0,
      detail: inProg.length
        ? inProg.map((w) => `${w.number} at ${w.stages[w.stage].name}${w.reworks ? " (rework)" : ""}`).join(", ")
        : planned.length ? `${joinList(planned.map((w) => w.number))} planned` : wos.length ? "Made and off the line" : "From finished stock",
    });
    raw.push({
      key: "quality", label: "Quality", done: planned.length === 0 && inProg.length === 0 && atQc.length === 0,
      detail: atQc.length ? atQc.map((w) => `${pendingInsp(w)?.number ?? w.number} waiting for inspection`).join(", ") : wos.some((w) => w.status === "done") ? "Passed final inspection" : "Final inspection after testing",
    });
  }
  raw.push({
    key: "dispatched", label: goods.length ? "Invoiced & dispatched" : "Invoiced", done: allBilled, blocked: !!(packedShip && hold),
    detail: allBilled
      ? joinList(invoices.map((i) => i.number))
      : packedShip
        ? hold ? `Credit hold: ${inr(hold.amount, "compact")} overdue (${hold.days} days)` : `${packedShip.number} packed, ready to dispatch`
        : g.dispatched > 0 ? `${g.dispatched} of ${g.ordered} dispatched` : packableNow.length ? "Ready to pack" : "Invoice raised when the goods leave",
  });
  if (goods.length) {
    raw.push({
      key: "transit", label: "In transit", done: g.dispatched >= g.ordered && onRoad.length === 0,
      detail: onRoad.length
        ? onRoad.map((s) => (arrived(s) ? `${s.number} at ${city}, waiting for signature` : `${s.number} · ${lastReached(s)?.place ?? "loading"}`)).join(", ")
        : g.dispatched > 0 ? "Arrived" : "Tracked checkpoint by checkpoint (simulated)",
    });
    raw.push({
      key: "delivered", label: "Delivered", done: g.ordered > 0 && g.delivered >= g.ordered,
      detail: g.delivered >= g.ordered && g.ordered > 0
        ? `Signed by ${shipments.filter((s) => s.status === "delivered").map((s) => s.receivedBy).filter(Boolean).slice(-1)[0] ?? "the customer"}`
        : g.delivered > 0 ? `${g.delivered} of ${g.ordered} delivered` : "Proof of delivery",
    });
  }
  raw.push({
    key: "paid", label: "Paid", done: allBilled && billed > 0 && paid >= billed, blocked: overdue.length > 0,
    detail: overdue.length
      ? `${overdue[0].inv.number} overdue ${overdue[0].s.daysOver} days`
      : billed > 0
        ? paid > 0 ? `${inr(paid, "compact")} of ${inr(billed, "compact")} received` : `${inr(billed - paid, "compact")} due ${relDay(statuses[0].inv.dueAt, now).toLowerCase()}`
        : advance > 0 ? `Advance of ${inr(advance, "compact")} received` : so.advancePct > 0 ? `${so.advancePct}% advance due with the order` : `${so.creditDays} days' credit after invoice`,
  });

  const cancelled = so.status === "cancelled";
  const firstOpen = cancelled ? -1 : raw.findIndex((r) => !r.done);
  const steps: Step[] = raw.map((r, k) => ({
    key: r.key, label: r.label, detail: r.detail,
    state: cancelled ? "todo" : firstOpen === -1 || k < firstOpen ? "done" : k === firstOpen ? (r.blocked ? "blocked" : "current") : "todo",
  }));
  const current = firstOpen >= 0 ? steps[firstOpen] : null;
  const progress = cancelled ? 0 : sum(steps, (s) => (s.state === "done" ? 1 : 0)) / steps.length;

  // ---- status, lateness and the next action
  const lateDays = Math.floor((now - so.promisedAt) / DAY);
  const late = !cancelled && lateDays > 0 && (g.dispatched < g.ordered || !servicesBilled);
  let status: OrderView["status"];
  let next: NextAction | null = null;
  if (cancelled) status = { label: "Cancelled", tone: "neutral" };
  else if (!current) status = { label: "Completed", tone: "ok" };
  else {
    switch (current.key) {
      case "material": {
        status = { label: makes ? "Waiting for material" : "Waiting for stock", tone: "warn" };
        if (po?.status === "awaiting") next = { label: `Approve ${po.number}`, role: "owner", intent: { type: "open-po", poId: po.id } };
        else if (po && startOfDay(po.expectedAt) <= now) next = { label: `Receive ${po.number}`, role: "store", intent: { type: "receive", poId: po.id } };
        else if (po) next = { label: `${po.number} due ${relDay(po.expectedAt, now).toLowerCase()}`, role: "purchase", intent: { type: "open-po", poId: po.id } };
        else next = { label: "Buy the shortage", role: "purchase", intent: { type: "buy", itemIds: shortIds } };
        break;
      }
      case "production": {
        const w = inProg[0];
        if (w) {
          status = { label: w.reworks ? "In rework" : "In production", tone: w.reworks ? "warn" : "info" };
          next = { label: `Record ${w.stages[w.stage].name} on ${w.number}`, role: "production", intent: { type: "record-stage", woId: w.id } };
        } else {
          status = { label: "Ready to start", tone: "accent" };
          next = { label: `Start ${planned[0].number}`, role: "production", intent: { type: "start-wo", woId: planned[0].id } };
        }
        break;
      }
      case "quality": {
        status = { label: "At quality check", tone: "hold" };
        const insp = atQc.map(pendingInsp).find(Boolean);
        next = insp ? { label: `Inspect ${insp.number}`, role: "qc", intent: { type: "inspect", inspectionId: insp.id } } : null;
        break;
      }
      case "dispatched": {
        if (packedShip && hold) {
          status = { label: "Credit hold", tone: "danger" };
          next = { label: "Release the hold", role: "accounts", intent: { type: "release-hold", soId: so.id } };
        } else if (packedShip) {
          status = { label: "Ready to dispatch", tone: "accent" };
          next = { label: `Dispatch ${packedShip.number}`, role: "accounts", intent: { type: "dispatch", shipmentId: packedShip.id } };
        } else if (packableNow.length) {
          status = { label: "Ready to pack", tone: "accent" };
          next = { label: `Pack ${so.number}`, role: "store", intent: { type: "pack", soId: so.id } };
        } else status = { label: g.dispatched > 0 ? "Part dispatched" : "Preparing", tone: "info" };
        break;
      }
      case "transit": {
        status = { label: "In transit", tone: "info" };
        const s = onRoad[0];
        if (s) next = arrived(s)
          ? { label: `Confirm delivery of ${s.number}`, role: "store", intent: { type: "deliver", shipmentId: s.id } }
          : { label: "Advance GPS (simulated)", role: null, intent: { type: "advance-shipment", shipmentId: s.id } };
        break;
      }
      case "delivered":
        status = { label: "Part delivered", tone: "info" };
        break;
      default: {
        const open = statuses.filter((x) => x.s.outstanding > 0).sort((a, b) => a.inv.issuedAt - b.inv.issuedAt)[0];
        status = overdue.length ? { label: "Payment overdue", tone: "danger" } : paid > 0 ? { label: "Part paid", tone: "info" } : { label: "Payment due", tone: "neutral" };
        if (open) next = { label: "Record payment", role: "accounts", intent: { type: "record-payment", invoiceId: open.inv.id } };
      }
    }
  }

  return {
    so, account: accountOf(data, so.accountId), total, steps, current, progress, status, late, lateDays: Math.max(0, lateDays), next, goods: g, makes,
    workOrders: wos, shipments, invoices, billed, paid, outstanding: Math.max(0, billed - paid), advance, advanceDue, hold,
  };
}

/** Order views for every sales order, newest first (cached per data version and minute) */
const orderCache = new WeakMap<CrmData, { minute: number; views: OrderView[] }>();
export function orderViews(data: CrmData, now: Millis): OrderView[] {
  if (!data.erp) return [];
  const minute = Math.floor(now / 60_000);
  const hit = orderCache.get(data);
  if (hit && hit.minute === minute) return hit.views;
  const views = [...data.erp.salesOrders].sort((a, b) => b.createdAt - a.createdAt).map((so) => orderView(data, so, now));
  orderCache.set(data, { minute, views });
  return views;
}

/** The sales order a won deal turned into (the open one, else the latest) */
export function orderForDeal(erp: ErpData | null, dealId: Id): SalesOrder | undefined {
  if (!erp) return undefined;
  const all = erp.salesOrders.filter((s) => s.dealId === dealId);
  return all.find((s) => s.status === "open") ?? all[all.length - 1];
}

/** Money position of a customer, for the CRM's account page */
export function accountMoney(data: CrmData, accountId: Id, now: Millis) {
  const erp = data.erp;
  if (!erp) return null;
  const rows = erp.invoices.filter((i) => i.accountId === accountId).map((inv) => invoiceStatus(erp, inv, data.workspace.state, now));
  return {
    openOrders: erp.salesOrders.filter((s) => s.accountId === accountId && s.status === "open").length,
    outstanding: sum(rows, (r) => r.outstanding),
    overdue: sum(rows.filter((r) => r.key === "overdue"), (r) => r.outstanding),
    oldestOverdueDays: Math.max(0, ...rows.filter((r) => r.key === "overdue").map((r) => r.daysOver)),
  };
}

// ---------------------------------------------------------------- production

export type WoState = "short" | "ready" | "running" | "rework" | "qc" | "done" | "cancelled";
export const WO_STATE: Record<WoState, { label: string; tone: OpsTone }> = {
  short: { label: "Waiting for material", tone: "warn" },
  ready: { label: "Ready to start", tone: "accent" },
  running: { label: "In progress", tone: "info" },
  rework: { label: "Rework", tone: "warn" },
  qc: { label: "At QC", tone: "hold" },
  done: { label: "Completed", tone: "ok" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export interface WoCard {
  wo: WorkOrder;
  item: Item;
  so: SalesOrder | undefined;
  account: Account | undefined;
  state: WoState;
  needs: MaterialNeed[];
  short: MaterialNeed[];
  /** Station the job is at now (or starts at) */
  station: string;
  /** Stations finished / total */
  progress: number;
  late: boolean;
  inspection: Inspection | undefined;
  /** Purchase order that covers the shortage, if any */
  po: PurchaseOrder | undefined;
}

export function woCard(data: CrmData, wo: WorkOrder, now: Millis): WoCard {
  const erp = data.erp!;
  const check = wo.status === "planned" ? materialCheck(erp, wo.id) : { needs: materialCheck(erp, wo.id).needs, ready: true };
  const short = check.needs.filter((n) => n.short > 0);
  const state: WoState =
    wo.status === "planned" ? (check.ready ? "ready" : "short")
      : wo.status === "in_progress" ? (wo.reworks > 0 ? "rework" : "running")
        : wo.status;
  const done = wo.status === "done" || wo.status === "qc" ? wo.stages.length : wo.stages.filter((s) => s.doneAt !== null).length;
  const so = soOf(erp, wo.soId);
  const po = short.length
    ? erp.purchaseOrders
      .filter((p) => (p.status === "open" || p.status === "awaiting") && p.lines.some((l) => short.some((n) => n.itemId === l.itemId) && l.qty > receivedQty(erp, l.id)))
      .sort((a, b) => a.expectedAt - b.expectedAt)[0]
    : undefined;
  return {
    wo, item: itemOf(erp, wo.itemId)!, so, account: so ? accountOf(data, so.accountId) : undefined, state, needs: check.needs, short,
    station: wo.stages[Math.min(wo.stage, wo.stages.length - 1)].name, progress: wo.stages.length ? done / wo.stages.length : 0,
    late: wo.dueAt < now && wo.status !== "done" && wo.status !== "cancelled",
    inspection: [...erp.inspections].reverse().find((i) => i.woId === wo.id), po,
  };
}

export type BoardColumn = "short" | "ready" | "running" | "qc" | "done";
export const BOARD_COLUMNS: { key: BoardColumn; label: string }[] = [
  { key: "short", label: "Planned" },
  { key: "ready", label: "Material ready" },
  { key: "running", label: "In progress" },
  { key: "qc", label: "QC" },
  { key: "done", label: "Completed" },
];

/** The shop-floor board: jobs by state; completed shows the last three weeks */
export function productionBoard(data: CrmData, now: Millis): Record<BoardColumn, WoCard[]> {
  const out: Record<BoardColumn, WoCard[]> = { short: [], ready: [], running: [], qc: [], done: [] };
  if (!data.erp) return out;
  for (const wo of data.erp.workOrders) {
    if (wo.status === "cancelled") continue;
    if (wo.status === "done" && (wo.finishedAt ?? 0) < now - 21 * DAY) continue;
    const c = woCard(data, wo, now);
    const col: BoardColumn = c.state === "rework" ? "running" : c.state === "cancelled" ? "done" : c.state;
    out[col].push(c);
  }
  out.short.sort((a, b) => a.wo.plannedStartAt - b.wo.plannedStartAt);
  out.ready.sort((a, b) => a.wo.plannedStartAt - b.wo.plannedStartAt);
  out.running.sort((a, b) => b.progress - a.progress || a.wo.dueAt - b.wo.dueAt);
  out.qc.sort((a, b) => a.wo.dueAt - b.wo.dueAt);
  out.done.sort((a, b) => (b.wo.finishedAt ?? 0) - (a.wo.finishedAt ?? 0));
  out.done = out.done.slice(0, 8);
  return out;
}

export type StationState = "idle" | "running" | "attention";
export interface StationView {
  name: string;
  /** Stack light: green running, amber attention (rework, or a job here can't start), off idle */
  state: StationState;
  jobs: WoCard[];
  /** Planned jobs whose first station is this one */
  waiting: WoCard[];
  note: string | null;
}

/** Shop-floor stations with the jobs at each (drives the machines in 3D) */
export function stationViews(data: CrmData, now: Millis): StationView[] {
  const cfg = erpOf(data.workspace.industry);
  if (!data.erp || !cfg?.make) return [];
  const cards = data.erp.workOrders.filter((w) => w.status === "in_progress" || w.status === "planned").map((w) => woCard(data, w, now));
  return cfg.stations.map((name) => {
    const jobs = cards.filter((c) => c.wo.status === "in_progress" && c.station === name);
    const waiting = cards.filter((c) => c.wo.status === "planned" && c.wo.stages[0]?.name === name);
    const blocked = waiting.filter((c) => c.state === "short" && c.wo.plannedStartAt <= endOfDay(now));
    const rework = jobs.find((j) => j.state === "rework");
    const state: StationState = rework ? "attention" : jobs.length ? "running" : blocked.length ? "attention" : "idle";
    const note = rework
      ? `${rework.wo.number} in rework`
      : jobs.length ? `${joinList(jobs.map((j) => j.wo.number))} running`
        : blocked.length ? `${blocked[0].wo.number} waiting for ${blocked[0].short.map((n) => itemOf(data.erp!, n.itemId)!.name).join(", ")}` : null;
    return { name, state, jobs, waiting, note };
  });
}

// ---------------------------------------------------------------- quality

export interface QcRow {
  insp: Inspection;
  wo: WorkOrder | undefined;
  item: Item;
  so: SalesOrder | undefined;
  account: Account | undefined;
}

export function qcRows(data: CrmData): { pending: QcRow[]; decided: QcRow[] } {
  const erp = data.erp;
  if (!erp) return { pending: [], decided: [] };
  const row = (insp: Inspection): QcRow => {
    const wo = woOf(erp, insp.woId);
    const so = soOf(erp, wo?.soId);
    return { insp, wo, item: itemOf(erp, insp.itemId)!, so, account: so ? accountOf(data, so.accountId) : undefined };
  };
  return {
    pending: erp.inspections.filter((i) => i.status === "pending").sort((a, b) => a.createdAt - b.createdAt).map(row),
    decided: erp.inspections.filter((i) => i.status !== "pending").sort((a, b) => (b.decidedAt ?? 0) - (a.decidedAt ?? 0)).map(row),
  };
}

// ---------------------------------------------------------------- purchase

export interface SuggestionGroup {
  supplier: Supplier;
  lines: (Suggestion & { item: Item; value: Paise })[];
  value: Paise;
  /** Something is short for an order or a job (not just below the reorder level) */
  urgent: boolean;
  /** The purchase officer's limit: the director approves orders above it */
  overLimit: boolean;
}

export function suggestionGroups(data: CrmData): SuggestionGroup[] {
  const erp = data.erp;
  const cfg = erpOf(data.workspace.industry);
  if (!erp || !cfg) return [];
  const by = new Map<Id, SuggestionGroup>();
  for (const s of purchaseSuggestions(erp)) {
    const item = itemOf(erp, s.itemId)!;
    const sup = supplierOf(erp, s.supplierId)!;
    const g = by.get(sup.id) ?? { supplier: sup, lines: [], value: 0, urgent: false, overLimit: false };
    g.lines.push({ ...s, item, value: s.qty * item.cost });
    g.value += s.qty * item.cost;
    g.urgent ||= s.short > 0;
    by.set(sup.id, g);
  }
  return [...by.values()]
    .map((g) => ({ ...g, overLimit: g.value > cfg.purchaseLimit * 100 }))
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.value - a.value);
}

export const PO_STATUS: Record<PurchaseOrder["status"], { label: string; tone: OpsTone }> = {
  awaiting: { label: "Awaiting approval", tone: "warn" },
  open: { label: "Open", tone: "info" },
  closed: { label: "Received", tone: "ok" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  rejected: { label: "Declined", tone: "danger" },
};

export interface PoView {
  po: PurchaseOrder;
  supplier: Supplier;
  value: Paise;
  totals: QuoteTotals;
  lines: { line: PurchaseOrder["lines"][number]; item: Item; received: number }[];
  ordered: number;
  received: number;
  grns: Grn[];
  /** Days past the expected date, while open */
  lateDays: number;
  status: { label: string; tone: OpsTone };
}

export function poView(data: CrmData, po: PurchaseOrder, now: Millis): PoView {
  const erp = data.erp!;
  const supplier = supplierOf(erp, po.supplierId)!;
  const lines = po.lines.map((line) => ({ line, item: itemOf(erp, line.itemId)!, received: receivedQty(erp, line.id) }));
  const lateDays = po.status === "open" ? Math.max(0, Math.floor((startOfDay(now) - startOfDay(po.expectedAt)) / DAY)) : 0;
  const base = PO_STATUS[po.status];
  const received = sum(lines, (l) => l.received);
  return {
    po, supplier, value: poValue(po), totals: poTotals(po, supplier.state, data.workspace.state), lines, ordered: sum(lines, (l) => l.line.qty), received,
    grns: erp.grns.filter((g) => g.poId === po.id).sort((a, b) => a.receivedAt - b.receivedAt), lateDays,
    status: po.status === "open" && lateDays > 0 ? { label: `${lateDays}d late`, tone: "warn" } : po.status === "open" && received > 0 ? { label: "Part received", tone: "info" } : base,
  };
}

// ---------------------------------------------------------------- dispatch

export interface ShipmentView {
  sh: Shipment;
  so: SalesOrder;
  account: Account | undefined;
  /** 0 at the plant gate, 1 at the customer */
  progress: number;
  reached: number;
  last: Checkpoint | null;
  next: Checkpoint | null;
  arrived: boolean;
  etaAt: Millis | null;
  interState: boolean;
  value: Paise;
  invoice: Invoice | undefined;
  hold: ReturnType<typeof creditHold>;
}

export function shipmentView(data: CrmData, sh: Shipment, now: Millis): ShipmentView {
  const erp = data.erp!;
  const so = soOf(erp, sh.soId)!;
  const account = accountOf(data, so.accountId);
  const cfg = erpOf(data.workspace.industry);
  const reached = sh.checkpoints.filter((c) => c.at !== null).length;
  const n = sh.checkpoints.length;
  const lines = sh.lines.map((l) => ({ ...so.lines.find((x) => x.id === l.soLineId)!, qty: l.qty }));
  return {
    sh, so, account,
    progress: sh.status === "delivered" ? 1 : n > 1 && reached > 0 ? (reached - 1) / (n - 1) : 0,
    reached, last: [...sh.checkpoints].reverse().find((c) => c.at !== null) ?? null, next: sh.checkpoints.find((c) => c.at === null) ?? null,
    arrived: n > 0 && reached === n, etaAt: sh.dispatchedAt && n ? sh.dispatchedAt + transitHours(sh.checkpoints) * HOUR : null,
    interState: !!account && account.state.toLowerCase() !== data.workspace.state.toLowerCase(),
    value: docTotals({ lines, placeOfSupply: so.placeOfSupply }, data.workspace.state).grand,
    invoice: sh.invoiceId ? invoiceOf(erp, sh.invoiceId) : undefined,
    hold: sh.status === "packed" && cfg ? creditHold(erp, cfg, data.workspace.state, so, now) : null,
  };
}

export interface PackRow {
  so: SalesOrder;
  account: Account | undefined;
  lines: ShipmentLine[];
  /** Everything still to ship is ready (else it's a part shipment) */
  complete: boolean;
}

export function dispatchQueues(data: CrmData, now: Millis) {
  const erp = data.erp;
  if (!erp) return { toPack: [] as PackRow[], packed: [] as ShipmentView[], transit: [] as ShipmentView[], delivered: [] as ShipmentView[] };
  const toPack: PackRow[] = [];
  for (const so of erp.salesOrders) {
    if (so.status !== "open" || erp.shipments.some((s) => s.soId === so.id && s.status === "packed")) continue;
    const lines = packable(erp, so.id);
    if (!lines.length) continue;
    const complete = so.lines.every((l) => {
      const kind = itemOf(erp, l.itemId)?.kind;
      if (kind === "service") return true;
      const ready = lines.find((x) => x.soLineId === l.id)?.qty ?? 0;
      return dispatchedQty(erp, l.id) + ready >= l.qty;
    });
    toPack.push({ so, account: accountOf(data, so.accountId), lines, complete });
  }
  const views = erp.shipments.map((s) => shipmentView(data, s, now));
  return {
    toPack: toPack.sort((a, b) => Number(b.complete) - Number(a.complete) || a.so.promisedAt - b.so.promisedAt),
    packed: views.filter((v) => v.sh.status === "packed").sort((a, b) => a.sh.packedAt - b.sh.packedAt),
    transit: views.filter((v) => v.sh.status === "dispatched").sort((a, b) => (a.sh.dispatchedAt ?? 0) - (b.sh.dispatchedAt ?? 0)),
    delivered: views.filter((v) => v.sh.status === "delivered" && v.sh.mode === "goods").sort((a, b) => (b.sh.deliveredAt ?? 0) - (a.sh.deliveredAt ?? 0)),
  };
}

// ---------------------------------------------------------------- billing

export interface InvoiceRow {
  inv: Invoice;
  account: Account | undefined;
  so: SalesOrder | undefined;
  totals: QuoteTotals;
  paid: Paise;
  status: ReturnType<typeof invoiceStatus>;
}

export function invoiceRows(data: CrmData, now: Millis): InvoiceRow[] {
  const erp = data.erp;
  if (!erp) return [];
  return [...erp.invoices]
    .sort((a, b) => b.issuedAt - a.issuedAt)
    .map((inv) => {
      const status = invoiceStatus(erp, inv, data.workspace.state, now);
      return { inv, account: accountOf(data, inv.accountId), so: soOf(erp, inv.soId), totals: status.totals, paid: status.paid, status };
    });
}

export interface AgeingBucket {
  key: "current" | "d30" | "d60" | "d90" | "d90plus";
  label: string;
  amount: Paise;
  count: number;
}

/** Receivables ageing by days past the due date */
export function ageing(rows: InvoiceRow[]): AgeingBucket[] {
  const b: AgeingBucket[] = [
    { key: "current", label: "Not yet due", amount: 0, count: 0 },
    { key: "d30", label: "1–30 days", amount: 0, count: 0 },
    { key: "d60", label: "31–60 days", amount: 0, count: 0 },
    { key: "d90", label: "61–90 days", amount: 0, count: 0 },
    { key: "d90plus", label: "Over 90 days", amount: 0, count: 0 },
  ];
  for (const r of rows) {
    if (r.status.outstanding <= 0) continue;
    const d = r.status.key === "overdue" ? r.status.daysOver : 0;
    const k = d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4;
    b[k].amount += r.status.outstanding;
    b[k].count++;
  }
  return b;
}

/** Money received but not yet matched to an invoice */
export const advancesHeld = (erp: ErpData) => sum(erp.receipts, unapplied);

// ---------------------------------------------------------------- KPIs

export interface OpsKpis {
  /** Open orders not yet fully delivered */
  inFlight: number;
  /** Open orders past their promised date with goods still to dispatch */
  late: number;
  /** Items whose open demand isn't covered by stock */
  shortages: number;
  stockValue: Paise;
  toCollect: Paise;
  overdue: Paise;
  overdueCount: number;
  approvals: number;
}

export function opsKpis(data: CrmData, now: Millis): OpsKpis {
  const erp = data.erp;
  if (!erp) return { inFlight: 0, late: 0, shortages: 0, stockValue: 0, toCollect: 0, overdue: 0, overdueCount: 0, approvals: 0 };
  const views = orderViews(data, now).filter((v) => v.so.status === "open");
  const rows = invoiceRows(data, now);
  const stock = stockRows(erp);
  const overdueRows = rows.filter((r) => r.status.key === "overdue");
  return {
    inFlight: views.filter((v) => v.current && v.current.key !== "paid").length,
    late: views.filter((v) => v.late).length,
    shortages: stock.filter((r) => r.short > 0).length,
    stockValue: sum(stock, (r) => r.value),
    toCollect: sum(rows, (r) => r.status.outstanding),
    overdue: sum(overdueRows, (r) => r.status.outstanding),
    overdueCount: overdueRows.length,
    approvals: erp.purchaseOrders.filter((p) => p.status === "awaiting").length + erp.adjustments.filter((a) => a.status === "pending").length,
  };
}

// ---------------------------------------------------------------- the site (3D zones) and the Today list

export type ZoneId = "overview" | "receiving" | "stores" | "floor" | "quality" | "dispatch" | "road" | "office";

export interface OpsTask {
  /** Stable key */
  id: string;
  /** Who sees it: these roles, plus these people (e.g. the salesperson who owns the order) */
  roles: Role[];
  userIds?: Id[];
  zone: ZoneId;
  title: string;
  detail: string;
  tone: OpsTone;
  at: Millis;
  action: { label: string; intent: UiIntent };
  /** The document it's about */
  doc: string;
}

const TONE_RANK: Record<OpsTone, number> = { danger: 0, warn: 1, hold: 2, accent: 3, info: 4, neutral: 5, ok: 6 };

/** Everything that needs someone's hand in operations right now */
export function opsTasks(data: CrmData, now: Millis): OpsTask[] {
  const erp = data.erp;
  const cfg = erpOf(data.workspace.industry);
  if (!erp || !cfg) return [];
  const out: OpsTask[] = [];
  const eod = endOfDay(now);
  const sod = startOfDay(now);
  const nameOf = (id: Id) => itemOf(erp, id)?.name ?? "item";
  const acct = (so: SalesOrder | undefined) => (so ? accountOf(data, so.accountId) : undefined);
  const qty = (n: number, item: Item) => `${n} × ${item.name}`;
  const cards = erp.workOrders.filter((w) => w.status === "planned").map((w) => woCard(data, w, now));

  // stores
  for (const po of erp.purchaseOrders) {
    if (po.status !== "open" || po.expectedAt > eod) continue;
    const sup = supplierOf(erp, po.supplierId)!;
    const late = Math.floor((sod - startOfDay(po.expectedAt)) / DAY);
    const waits = cards.filter((c) => c.state === "short" && c.short.every((n) => po.lines.some((l) => l.itemId === n.itemId))).map((c) => c.wo.number);
    out.push({
      id: `receive:${po.id}`, roles: ["store"], zone: "receiving", doc: po.number, at: po.expectedAt, tone: late > 0 ? "warn" : "info",
      title: `Receive ${po.number} from ${sup.name}`,
      detail: [late > 0 ? `${plural(late, "day")} late` : "Expected today", plural(po.lines.length, "item"), waits.length ? `${joinList(waits)} waits for it` : ""].filter(Boolean).join(" · "),
      action: { label: "Receive", intent: { type: "receive", poId: po.id } },
    });
  }
  const q = dispatchQueues(data, now);
  for (const r of q.toPack.filter((x) => x.complete)) {
    out.push({
      id: `pack:${r.so.id}`, roles: ["store"], zone: "dispatch", doc: r.so.number, at: r.so.promisedAt, tone: "accent",
      title: `Pack ${r.so.number} for ${r.account?.name ?? "the customer"}`,
      detail: `${plural(r.lines.filter((l) => l.godown).length, "line")} ready · promised ${fmtDate(r.so.promisedAt)}`,
      action: { label: "Pack", intent: { type: "pack", soId: r.so.id } },
    });
  }
  for (const v of q.transit.filter((x) => x.arrived)) {
    out.push({
      id: `deliver:${v.sh.id}`, roles: ["store", "accounts"], zone: "road", doc: v.sh.number, at: v.last?.at ?? now, tone: "info",
      title: `Confirm delivery: ${v.sh.number} at ${v.account?.city ?? "the customer"}`,
      detail: `Arrived ${ago(v.last?.at ?? now, now)}. Record who signed the proof of delivery.`,
      action: { label: "Confirm", intent: { type: "deliver", shipmentId: v.sh.id } },
    });
  }

  // purchase
  for (const g of suggestionGroups(data)) {
    const urgent = g.lines.filter((l) => l.short > 0);
    const lines = urgent.length ? urgent : g.lines;
    out.push({
      id: `buy:${g.supplier.id}`, roles: ["purchase"], zone: "receiving", doc: g.supplier.name, at: now, tone: urgent.length ? "warn" : "info",
      title: urgent.length ? `Buy from ${g.supplier.name}: ${joinList(lines.map((l) => l.item.name)).slice(0, 90)}` : `Restock from ${g.supplier.name}`,
      detail: `${urgent.length ? lines.map((l) => l.reason).join("; ") : `${plural(lines.length, "item")} below reorder level`} · about ${inr(sum(lines, (l) => l.value), "compact")}${g.overLimit ? ", the director approves it" : ""}`,
      action: { label: "Raise PO", intent: { type: "buy", itemIds: lines.map((l) => l.itemId) } },
    });
  }
  for (const po of erp.purchaseOrders) {
    const sup = supplierOf(erp, po.supplierId)!;
    const late = po.status === "open" ? Math.floor((sod - startOfDay(po.expectedAt)) / DAY) : 0;
    if (late > 0) {
      out.push({
        id: `chase:${po.id}`, roles: ["purchase"], zone: "receiving", doc: po.number, at: po.expectedAt, tone: "warn",
        title: `Chase ${sup.name}: ${po.number} is ${plural(late, "day")} late`,
        detail: `Expected ${fmtDate(po.expectedAt)}. Call ${sup.contact} for a new date.`,
        action: { label: "Open", intent: { type: "open-po", poId: po.id } },
      });
    }
    if (po.status === "rejected" && (po.approval?.decidedAt ?? 0) > now - 7 * DAY) {
      out.push({
        id: `revise:${po.id}`, roles: ["purchase"], userIds: [po.createdBy], zone: "office", doc: po.number, at: po.approval!.decidedAt!, tone: "warn",
        title: `Revise ${po.number}: declined`, detail: po.approval?.comment ? `“${po.approval.comment}”` : "The director declined it.",
        action: { label: "Open", intent: { type: "open-po", poId: po.id } },
      });
    }
  }

  // director's approvals
  for (const po of erp.purchaseOrders.filter((p) => p.status === "awaiting")) {
    const sup = supplierOf(erp, po.supplierId)!;
    out.push({
      id: `approve-po:${po.id}`, roles: ["owner"], zone: "office", doc: po.number, at: po.createdAt, tone: "warn",
      title: `Approve ${po.number}: ${inr(poValue(po), "compact")} to ${sup.name}`,
      detail: `${po.reason} · above the ${inr(cfg.purchaseLimit * 100, "compact")} purchase limit`,
      action: { label: "Review", intent: { type: "open-po", poId: po.id } },
    });
  }
  for (const a of erp.adjustments.filter((x) => x.status === "pending")) {
    const item = itemOf(erp, a.itemId)!;
    out.push({
      id: `approve-adj:${a.id}`, roles: ["owner"], zone: "stores", doc: a.number, at: a.requestedAt, tone: "warn",
      title: `Approve ${a.number}: ${a.qty > 0 ? "+" : ""}${a.qty} ${item.name}`, detail: a.reason,
      action: { label: "Review", intent: { type: "decide-adjustment", adjustmentId: a.id } },
    });
  }

  // shop floor
  if (cfg.make) {
    for (const c of cards) {
      if (c.wo.plannedStartAt > eod) continue;
      const so = c.so;
      if (c.state === "ready") {
        out.push({
          id: `start:${c.wo.id}`, roles: ["production"], zone: "floor", doc: c.wo.number, at: c.wo.plannedStartAt, tone: "accent",
          title: `Start ${c.wo.number}: ${qty(c.wo.qty, c.item)}`,
          detail: `${so ? `${so.number} for ${acct(so)?.name} · ` : ""}material reserved · first station ${c.station}`,
          action: { label: "Start", intent: { type: "start-wo", woId: c.wo.id } },
        });
      } else {
        out.push({
          id: `blocked:${c.wo.id}`, roles: ["production"], zone: "floor", doc: c.wo.number, at: c.wo.plannedStartAt, tone: "warn",
          title: `${c.wo.number} can't start: ${joinList(c.short.map((n) => nameOf(n.itemId)))} short`,
          detail: c.po ? `${c.po.number} ${c.po.status === "awaiting" ? "is awaiting approval" : `due ${relDay(c.po.expectedAt, now).toLowerCase()}`}` : "Not ordered yet: purchase has it in their list",
          action: c.po ? { label: `Open ${c.po.number}`, intent: { type: "open-po", poId: c.po.id } } : { label: "Open", intent: { type: "open-wo", woId: c.wo.id } },
        });
      }
    }
    for (const w of erp.workOrders.filter((x) => x.status === "in_progress")) {
      const item = itemOf(erp, w.itemId)!;
      out.push({
        id: `stage:${w.id}`, roles: ["production"], zone: "floor", doc: w.number, at: w.startedAt ?? now, tone: w.reworks ? "warn" : "info",
        title: `${w.number} at ${w.stages[w.stage].name}${w.reworks ? " (rework)" : ""}`,
        detail: `${qty(w.qty, item)} · station ${w.stage + 1} of ${w.stages.length}`,
        action: { label: `${w.stages[w.stage].name} done`, intent: { type: "record-stage", woId: w.id } },
      });
    }
    for (const r of qcRows(data).pending) {
      out.push({
        id: `inspect:${r.insp.id}`, roles: ["qc"], zone: "quality", doc: r.insp.number, at: r.insp.createdAt, tone: "hold",
        title: `Inspect ${r.insp.number}: ${qty(r.insp.qty, r.item)}`,
        detail: `${r.wo?.number ?? ""}${r.so ? ` for ${r.so.number}` : ""} · off the line ${ago(r.insp.createdAt, now)}`,
        action: { label: "Inspect", intent: { type: "inspect", inspectionId: r.insp.id } },
      });
    }
  }

  // accounts
  for (const v of q.packed) {
    if (v.hold) {
      out.push({
        id: `hold:${v.sh.id}`, roles: ["accounts", "owner"], zone: "dispatch", doc: v.so.number, at: v.sh.packedAt, tone: "danger",
        title: `${v.so.number} on credit hold`,
        detail: `${v.account?.name}: ${inr(v.hold.amount, "compact")} overdue (oldest ${v.hold.days} days). Collect it, or release the hold with a reason.`,
        action: { label: "Release hold", intent: { type: "release-hold", soId: v.so.id } },
      });
    } else {
      out.push({
        id: `dispatch:${v.sh.id}`, roles: ["accounts"], zone: "dispatch", doc: v.sh.number, at: v.sh.packedAt, tone: "accent",
        title: `Dispatch ${v.sh.number} to ${v.account?.city ?? "the customer"}`,
        detail: `${inr(v.value, "compact")} · the invoice${v.sh.mode === "goods" ? " and e-way bill are" : " is"} raised on dispatch`,
        action: { label: "Dispatch", intent: { type: "dispatch", shipmentId: v.sh.id } },
      });
    }
  }
  const rows = invoiceRows(data, now);
  const overdueBy = new Map<Id, InvoiceRow[]>();
  for (const r of rows) if (r.status.key === "overdue") overdueBy.set(r.inv.accountId, [...(overdueBy.get(r.inv.accountId) ?? []), r]);
  for (const [accountId, rs] of overdueBy) {
    const oldest = [...rs].sort((a, b) => b.status.daysOver - a.status.daysOver)[0];
    out.push({
      id: `collect:${accountId}`, roles: ["accounts"], zone: "office", doc: oldest.inv.number, at: oldest.inv.dueAt, tone: oldest.status.daysOver > cfg.holdAfterDays ? "danger" : "warn",
      title: `Collect ${inr(sum(rs, (r) => r.status.outstanding), "compact")} from ${accountOf(data, accountId)?.name ?? "customer"}`,
      detail: `${joinList(rs.map((r) => r.inv.number))} · oldest ${oldest.status.daysOver} days overdue`,
      action: { label: "Record payment", intent: { type: "record-payment", invoiceId: oldest.inv.id } },
    });
  }
  const unexported = erp.invoices.filter((i) => i.exportedAt === null);
  if (unexported.length) {
    out.push({
      id: "tally", roles: ["accounts"], zone: "office", doc: unexported[0].number, at: Math.min(...unexported.map((i) => i.issuedAt)), tone: "info",
      title: `Export ${plural(unexported.length, "invoice")} to Tally`,
      detail: `Issued since ${fmtDate(Math.min(...unexported.map((i) => i.issuedAt)))}. A simulated XML file for the accountant.`,
      action: { label: "Export", intent: { type: "export-tally" } },
    });
  }

  // sales: the salesperson follows their customers' orders
  for (const v of orderViews(data, now)) {
    if (v.so.status !== "open") continue;
    if (v.late) {
      out.push({
        id: `late:${v.so.id}`, roles: ["owner", "manager"], userIds: [v.so.ownerId], zone: "overview", doc: v.so.number, at: v.so.promisedAt, tone: "warn",
        title: `${v.so.number} for ${v.account?.name ?? "customer"} is ${plural(v.lateDays, "day")} late`,
        detail: `Promised ${fmtDate(v.so.promisedAt)}. ${v.current?.state === "blocked" ? v.current.detail : `Now ${v.status.label.toLowerCase()}`}.`,
        action: { label: "Open", intent: { type: "open-so", soId: v.so.id } },
      });
    }
    if (v.advanceDue > 0 && v.paid === 0 && v.advance === 0 && v.so.createdAt < now - 3 * DAY && v.goods.dispatched === 0) {
      out.push({
        id: `advance:${v.so.id}`, roles: ["manager"], userIds: [v.so.ownerId], zone: "office", doc: v.so.number, at: v.so.createdAt + 3 * DAY, tone: "warn",
        title: `Ask ${v.account?.name ?? "the customer"} for the advance`,
        detail: `${v.so.advancePct}% (${inr(v.advanceDue, "compact")}) on ${v.so.number}, ordered ${ago(v.so.createdAt, now)}.`,
        action: { label: "Open", intent: { type: "open-so", soId: v.so.id } },
      });
    }
  }

  return out.sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone] || a.at - b.at);
}

/** The operations part of someone's Today list */
export function opsTasksFor(data: CrmData, actor: User, now: Millis): OpsTask[] {
  return opsTasks(data, now).filter((t) => t.roles.includes(actor.role) || t.userIds?.includes(actor.id));
}

export interface ZoneSummary {
  zone: ZoneId;
  title: string;
  value: string;
  tone: OpsTone;
  count: number;
}

/** One label per zone of the site, for the Operations View */
export function siteSummary(data: CrmData, now: Millis): ZoneSummary[] {
  const erp = data.erp;
  const cfg = erpOf(data.workspace.industry);
  if (!erp || !cfg) return [];
  const eod = endOfDay(now);
  const due = erp.purchaseOrders.filter((p) => p.status === "open" && p.expectedAt <= eod).length;
  const stock = stockRows(erp);
  const short = stock.filter((r) => r.status === "short").length;
  const low = stock.filter((r) => r.status === "low").length;
  const q = dispatchQueues(data, now);
  const held = q.packed.filter((v) => v.hold).length;
  const rows = invoiceRows(data, now);
  const overdue = rows.filter((r) => r.status.key === "overdue");
  const out: ZoneSummary[] = [
    { zone: "receiving", title: "Receiving", value: due ? `${plural(due, "delivery", "deliveries")} due` : "Nothing due", tone: due ? "info" : "neutral", count: due },
    { zone: "stores", title: "Stores", value: short ? `${short} short` : low ? `${low} low` : "All in stock", tone: short ? "danger" : low ? "warn" : "ok", count: short + low },
  ];
  if (cfg.make) {
    const st = stationViews(data, now);
    const running = st.reduce((s, x) => s + x.jobs.length, 0);
    const attention = st.filter((x) => x.state === "attention").length;
    const waiting = erp.inspections.filter((i) => i.status === "pending").length;
    out.push({ zone: "floor", title: "Shop floor", value: `${running} running${attention ? ` · ${attention} attention` : ""}`, tone: attention ? "warn" : running ? "accent" : "neutral", count: running });
    out.push({ zone: "quality", title: "Quality", value: waiting ? `${waiting} waiting` : "Clear", tone: waiting ? "hold" : "ok", count: waiting });
  }
  out.push({
    zone: "dispatch", title: "Dispatch", value: q.packed.length ? `${q.packed.length - held} ready${held ? ` · ${held} on hold` : ""}` : "Nothing packed",
    tone: held ? "danger" : q.packed.length ? "accent" : "neutral", count: q.packed.length,
  });
  out.push({ zone: "road", title: "On the road", value: `${plural(q.transit.length, "truck")}`, tone: q.transit.length ? "info" : "neutral", count: q.transit.length });
  out.push({
    zone: "office", title: "Accounts", value: overdue.length ? `${inr(sum(overdue, (r) => r.status.outstanding), "compact")} overdue` : "Nothing overdue",
    tone: overdue.length ? "danger" : "ok", count: overdue.length,
  });
  return out;
}

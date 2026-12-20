/**
 * Stock: the ledger and the allocation run.
 *
 * On-hand is never stored. It is the sum of movements per item and godown, so it can't drift from its history.
 * Allocation is computed too (like an MRP netting run): open demand is covered from on-hand stock in order of need
 * date, with goods already packed first. One rule, used everywhere: an order line is "ready" when its demand is
 * covered, a work order can start when all its materials are covered, and what's left over is "free".
 * Both results are cached per data version (immer gives a new object on every change), so reads are cheap.
 */
import type { Id, Millis } from "../types";
import type { ErpData, GodownId, Item, Movement } from "./types";

export const GODOWNS: GodownId[] = ["MS", "FG", "QC", "RJ"];
type ByGodown = Record<GodownId, number>;
const zero = (): ByGodown => ({ MS: 0, FG: 0, QC: 0, RJ: 0 });

/** Where an item is picked from when it's sold or consumed */
export const pickGodown = (item: Pick<Item, "kind">): GodownId => (item.kind === "make" ? "FG" : "MS");
export const isStocked = (item: Pick<Item, "kind">) => item.kind !== "service";

// ---------------------------------------------------------------- balances

const balanceCache = new WeakMap<Movement[], Map<Id, ByGodown>>();

/** On-hand per item and godown: the sum of the ledger. */
export function balances(erp: ErpData): Map<Id, ByGodown> {
  let m = balanceCache.get(erp.movements);
  if (!m) {
    m = new Map();
    for (const mv of erp.movements) {
      let b = m.get(mv.itemId);
      if (!b) m.set(mv.itemId, (b = zero()));
      b[mv.godown] += mv.qty;
    }
    balanceCache.set(erp.movements, m);
  }
  return m;
}

export const onHand = (erp: ErpData, itemId: Id, godown?: GodownId): number => {
  const b = balances(erp).get(itemId);
  if (!b) return 0;
  return godown ? b[godown] : b.MS + b.FG + b.QC + b.RJ;
};

/** Running balance per (item, godown) through the ledger: the lowest point it ever reached. Used by tests and the item page. */
export function lowestBalance(movements: Movement[], itemId: Id, godown: GodownId): number {
  let bal = 0;
  let low = 0;
  const rows = movements.filter((m) => m.itemId === itemId && m.godown === godown).sort((a, b) => a.at - b.at || (a.qty > b.qty ? -1 : 1));
  for (const r of rows) {
    bal += r.qty;
    low = Math.min(low, bal);
  }
  return low;
}

// ---------------------------------------------------------------- demand

export interface Demand {
  /** so:<lineId> or wo:<woId>:<itemId> */
  key: string;
  itemId: Id;
  godown: GodownId;
  qty: number;
  needAt: Millis;
  /** 0 = already packed (physically set aside), 1 = open */
  priority: 0 | 1;
  /** Document that needs it, for "short for SO-2041" */
  ref: string;
  createdAt: Millis;
}

const shippedQty = (erp: ErpData, soLineId: Id, statuses: ("packed" | "dispatched" | "delivered")[]) => {
  let n = 0;
  for (const s of erp.shipments) {
    if (!statuses.includes(s.status)) continue;
    for (const l of s.lines) if (l.soLineId === soLineId) n += l.qty;
  }
  return n;
};
export const dispatchedQty = (erp: ErpData, soLineId: Id) => shippedQty(erp, soLineId, ["dispatched", "delivered"]);
export const packedQty = (erp: ErpData, soLineId: Id) => shippedQty(erp, soLineId, ["packed"]);

/** Every open need for stock: order lines not yet dispatched, and materials for work orders not yet started. */
export function openDemand(erp: ErpData): Demand[] {
  const items = new Map(erp.items.map((i) => [i.id, i]));
  const out: Demand[] = [];
  for (const so of erp.salesOrders) {
    if (so.status !== "open") continue;
    for (const l of so.lines) {
      const item = items.get(l.itemId);
      if (!item || !isStocked(item)) continue;
      const packed = packedQty(erp, l.id);
      const open = l.qty - dispatchedQty(erp, l.id) - packed;
      const base = { itemId: item.id, godown: pickGodown(item), needAt: so.promisedAt, ref: so.number, createdAt: so.createdAt };
      if (packed > 0) out.push({ ...base, key: `so:${l.id}:packed`, qty: packed, priority: 0 });
      if (open > 0) out.push({ ...base, key: `so:${l.id}`, qty: open, priority: 1 });
    }
  }
  for (const wo of erp.workOrders) {
    if (wo.status !== "planned") continue;
    const bom = erp.boms.find((b) => b.itemId === wo.itemId);
    for (const c of bom?.components ?? []) {
      out.push({
        key: `wo:${wo.id}:${c.itemId}`, itemId: c.itemId, godown: "MS", qty: c.qty * wo.qty, needAt: wo.plannedStartAt, priority: 1, ref: wo.number, createdAt: wo.createdAt,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- allocation

export interface Position {
  itemId: Id;
  byGodown: ByGodown;
  /** On hand where it's picked from (MS for bought items and materials, FG for made items) */
  available: number;
  demand: number;
  allocated: number;
  free: number;
  short: number;
  /** Ordered from suppliers, not yet received */
  onOrder: number;
  /** Made items: units on work orders not yet through QC */
  inProduction: number;
  /** Documents whose need isn't covered yet */
  shortFor: string[];
}

export interface AllocationRun {
  byKey: Map<string, number>;
  positions: Map<Id, Position>;
}

const allocCache = new WeakMap<ErpData, AllocationRun>();

/** Quantity still to receive per PO line */
export function receivedQty(erp: ErpData, poLineId: Id): number {
  let n = 0;
  for (const g of erp.grns) for (const l of g.lines) if (l.poLineId === poLineId) n += l.qty;
  return n;
}

export function allocate(erp: ErpData): AllocationRun {
  const hit = allocCache.get(erp);
  if (hit) return hit;
  const bal = balances(erp);
  const demand = openDemand(erp).sort((a, b) => a.priority - b.priority || a.needAt - b.needAt || a.createdAt - b.createdAt || a.key.localeCompare(b.key));
  const left = new Map<string, number>();
  const byKey = new Map<string, number>();
  for (const dm of demand) {
    const k = `${dm.itemId}|${dm.godown}`;
    const have = left.has(k) ? left.get(k)! : Math.max(0, bal.get(dm.itemId)?.[dm.godown] ?? 0);
    const take = Math.min(have, dm.qty);
    left.set(k, have - take);
    byKey.set(dm.key, (byKey.get(dm.key) ?? 0) + take);
  }

  const onOrder = new Map<Id, number>();
  for (const po of erp.purchaseOrders) {
    if (po.status !== "open" && po.status !== "awaiting") continue;
    for (const l of po.lines) onOrder.set(l.itemId, (onOrder.get(l.itemId) ?? 0) + Math.max(0, l.qty - receivedQty(erp, l.id)));
  }
  const inProd = new Map<Id, number>();
  for (const wo of erp.workOrders) {
    if (wo.status === "planned" || wo.status === "in_progress" || wo.status === "qc") inProd.set(wo.itemId, (inProd.get(wo.itemId) ?? 0) + wo.qty);
  }

  const positions = new Map<Id, Position>();
  for (const item of erp.items) {
    const g = pickGodown(item);
    const b = bal.get(item.id) ?? zero();
    const mine = demand.filter((x) => x.itemId === item.id);
    const dem = mine.reduce((s, x) => s + x.qty, 0);
    const alloc = mine.reduce((s, x) => s + (byKey.get(x.key) ?? 0), 0);
    positions.set(item.id, {
      itemId: item.id,
      byGodown: { ...b },
      available: b[g],
      demand: dem,
      allocated: alloc,
      free: Math.max(0, b[g] - alloc),
      short: dem - alloc,
      onOrder: onOrder.get(item.id) ?? 0,
      inProduction: inProd.get(item.id) ?? 0,
      shortFor: [...new Set(mine.filter((x) => (byKey.get(x.key) ?? 0) < x.qty).map((x) => x.ref))],
    });
  }
  const run = { byKey, positions };
  allocCache.set(erp, run);
  return run;
}

/** Units of an order line covered by stock (packed + ready to pack) */
export const allocatedTo = (erp: ErpData, soLineId: Id) => {
  const r = allocate(erp).byKey;
  return (r.get(`so:${soLineId}`) ?? 0) + (r.get(`so:${soLineId}:packed`) ?? 0);
};

export interface MaterialNeed {
  itemId: Id;
  required: number;
  allocated: number;
  short: number;
  /** On hand in main stores (whether or not reserved for an earlier job) */
  onHand: number;
}

/** Material check for a planned work order: every component, how much is covered in need-date order. */
export function materialCheck(erp: ErpData, woId: Id): { needs: MaterialNeed[]; ready: boolean } {
  const wo = erp.workOrders.find((w) => w.id === woId);
  const bom = wo && erp.boms.find((b) => b.itemId === wo.itemId);
  if (!wo || !bom) return { needs: [], ready: false };
  const run = allocate(erp);
  const needs = bom.components.map((c) => {
    const required = c.qty * wo.qty;
    const allocated = wo.status === "planned" ? (run.byKey.get(`wo:${wo.id}:${c.itemId}`) ?? 0) : required;
    return { itemId: c.itemId, required, allocated, short: required - allocated, onHand: onHand(erp, c.itemId, "MS") };
  });
  return { needs, ready: needs.every((n) => n.short <= 0) };
}

export interface Suggestion {
  itemId: Id;
  supplierId: Id;
  qty: number;
  /** Plain reason, e.g. "Short 4 for WO-3014, WO-3016" or "Below reorder level 10" */
  reason: string;
  short: number;
}

/**
 * What to buy: min/max reorder point netted against open demand and open orders.
 * projected = on hand − open demand + on order. Below the reorder level → order enough to get back to it, rounded up
 * to the usual order quantity.
 */
export function purchaseSuggestions(erp: ErpData): Suggestion[] {
  const run = allocate(erp);
  const out: Suggestion[] = [];
  for (const item of erp.items) {
    if ((item.kind !== "buy" && item.kind !== "material") || !item.supplierId) continue;
    const p = run.positions.get(item.id)!;
    const projected = p.available - p.demand + p.onOrder;
    if (projected >= item.reorderLevel && !(p.short > p.onOrder)) continue;
    const need = Math.max(1, item.reorderLevel - projected, p.short - p.onOrder);
    const pack = Math.max(1, item.reorderQty);
    const qty = Math.ceil(need / pack) * pack;
    const uncovered = Math.max(0, p.short - p.onOrder);
    out.push({
      itemId: item.id,
      supplierId: item.supplierId,
      qty,
      short: uncovered,
      reason: uncovered > 0 ? `Short ${uncovered} for ${p.shortFor.slice(0, 3).join(", ")}${p.shortFor.length > 3 ? "…" : ""}` : `Below reorder level ${item.reorderLevel}`,
    });
  }
  return out.sort((a, b) => b.short - a.short || a.itemId.localeCompare(b.itemId));
}

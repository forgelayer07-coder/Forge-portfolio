/**
 * Operations commands: the only way operations data changes. Same contract as the CRM commands:
 * validate (rules, then permissions) → apply → write stock movements and ledger facts in the same step → Done or Problem.
 *
 * Every stock change is a movement that names its document, so on-hand can always be traced. Derived reads inside a
 * command use a snapshot of the draft (immer's current), never a stale cache.
 */
import { current, isDraft, type Draft } from "immer";
import { lc } from "../blueprints";
import { emit, invalid, missing, newId, type Ctx, type D, type Recipe } from "../commands";
import { DAY, at, fmtDate, fyLabel, relDay } from "../dates";
import { inr } from "../money";
import type { Problem } from "../policy";
import { liveQuote } from "../stages";
import type { CrmData, Id, Paise } from "../types";
import { invoiceTotals, overdueFor, paidOn, unapplied } from "./billing";
import { erpOf, type ErpBlueprint } from "./config";
import {
  adjNumber, docTotals, ewayNumber, grnNumber, invoiceNumber, needsEwayBill, poNumber, poValue, qcNumber, rctNumber, routeFor, shipmentNumber,
  soNumber, woNumber,
} from "./docs";
import { opsProblem } from "./policy";
import { allocate, allocatedTo, dispatchedQty, materialCheck, onHand, packedQty, pickGodown, receivedQty } from "./stock";
import type {
  ErpData, GodownId, Inspection, Item, Movement, PayMode, PurchaseOrder, SalesOrder, Shipment, ShipmentLine, SoLine, WorkOrder,
} from "./types";

// ---------------------------------------------------------------- helpers

type E = Draft<ErpData>;

const NO_OPS: Problem = {
  code: "ops.off",
  kind: "rule",
  title: "No operations in this industry",
  message: "In the demo, this industry runs on the CRM alone.",
  remedy: "Switch to Manufacturing, Trading or Retail in Settings to see operations.",
};

function ops(d: D, ctx: Ctx): { erp: E; cfg: ErpBlueprint } | Problem {
  const cfg = erpOf(ctx.bp.id);
  if (!d.erp || !cfg) return NO_OPS;
  return { erp: d.erp, cfg };
}

/** Read-only snapshot of the operations data as it stands inside this command */
const snap = (d: D): ErpData => (isDraft(d.erp) ? current(d.erp!) : d.erp) as ErpData;

const itemOf = (erp: E | ErpData, id: Id) => erp.items.find((i) => i.id === id);
const joinList = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const qtyName = (qty: number, item: Pick<Item, "name" | "unit">) => `${qty} × ${item.name}`;

function move(d: D, ctx: Ctx, m: Omit<Movement, "id" | "at" | "by"> & { by?: Movement["by"] }) {
  d.erp!.movements.push({ id: newId(d, "mv"), at: ctx.now, by: m.by ?? ctx.actor.id, itemId: m.itemId, godown: m.godown, qty: m.qty, kind: m.kind, ref: m.ref, docId: m.docId });
}

/** Next working day (Mon–Sat) at the given hour */
export function nextWorkday(t: number, hour = 9) {
  let x = at(t + DAY, hour);
  if (new Date(x).getDay() === 0) x += DAY;
  return x;
}

const soOf = (erp: E | ErpData, id: Id | null) => (id ? erp.salesOrders.find((s) => s.id === id) : undefined);

// ---------------------------------------------------------------- sales orders

function customerPo(name: string, n: number, now: number) {
  const initials = name.replace(/[^A-Za-z ]/g, "").split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0].toUpperCase()).join("");
  return `PO/${initials}/${fyLabel(now)}/${100 + (n % 900)}`;
}

function addOrder(
  d: D,
  ctx: Ctx,
  cfg: ErpBlueprint,
  o: { dealId: Id | null; quoteId: Id | null; accountId: Id; ownerId: Id; source: string; lines: SoLine[]; placeOfSupply: string; by: Id | "automation" },
): Draft<SalesOrder> {
  const erp = d.erp!;
  const account = d.accounts.find((a) => a.id === o.accountId)!;
  const makes = o.lines.some((l) => itemOf(erp, l.itemId)?.kind === "make");
  const n = ++erp.seq.so;
  const so: SalesOrder = {
    id: newId(d, "so"), number: soNumber(n), dealId: o.dealId, quoteId: o.quoteId, accountId: o.accountId, ownerId: o.ownerId, source: o.source,
    customerPo: customerPo(account.name, n, ctx.now), lines: o.lines, placeOfSupply: o.placeOfSupply, shipTo: `${account.city}, ${account.state}`,
    advancePct: cfg.advancePct, creditDays: cfg.creditDays, promisedAt: at(ctx.now + (makes ? cfg.promiseDays.make : cfg.promiseDays.buy) * DAY, 17),
    createdAt: ctx.now, status: "open", cancelledReason: null, release: null,
  };
  erp.salesOrders.push(so);
  const total = docTotals(so, ctx.bp.company.state).grand;
  emit(d, ctx, {
    actorId: o.by, kind: "so.created", entity: "so", entityId: so.id, dealId: so.dealId,
    summary: `${so.number} opened for ${account.name}: ${inr(total)}, promised by ${fmtDate(so.promisedAt)}`,
  });
  return erp.salesOrders[erp.salesOrders.length - 1];
}

function newWorkOrder(d: D, ctx: Ctx, o: { item: Item; qty: number; so?: Draft<SalesOrder> | SalesOrder; line?: SoLine; by: Id | "automation" }): WorkOrder {
  const erp = d.erp!;
  const bom = erp.boms.find((b) => b.itemId === o.item.id)!;
  const start = nextWorkday(ctx.now);
  const days = bom.days.reduce((s, x) => s + x, 0);
  const wo: WorkOrder = {
    id: newId(d, "w"), number: woNumber(++erp.seq.wo), itemId: o.item.id, qty: o.qty, soId: o.so?.id ?? null, soLineId: o.line?.id ?? null,
    status: "planned", stages: bom.routing.map((name, i) => ({ name, days: bom.days[i], doneAt: null, by: null })), stage: 0,
    plannedStartAt: start, dueAt: o.so ? Math.max(start + days * DAY, o.so.promisedAt - 3 * DAY) : start + (days + 2) * DAY,
    startedAt: null, finishedAt: null, reworks: 0, scrapped: 0, createdAt: ctx.now,
  };
  erp.workOrders.push(wo);
  emit(d, ctx, {
    actorId: o.by, kind: "wo.planned", entity: "wo", entityId: wo.id, dealId: o.so?.dealId ?? null,
    summary: `Planned ${wo.number}: ${qtyName(o.qty, o.item)}${o.so ? ` for ${o.so.number}` : ""}`,
  });
  return wo;
}

/** Plan work orders for every made line not covered by finished stock or an existing job. Returns the new jobs. */
function planShortfall(d: D, ctx: Ctx, so: Draft<SalesOrder>, by: Id | "automation"): WorkOrder[] {
  const out: WorkOrder[] = [];
  for (const line of so.lines) {
    const item = itemOf(d.erp!, line.itemId);
    if (item?.kind !== "make") continue;
    const s = snap(d);
    const covered = allocatedTo(s, line.id) + dispatchedQty(s, line.id);
    const inPlan = s.workOrders.filter((w) => w.soLineId === line.id && (w.status === "planned" || w.status === "in_progress" || w.status === "qc")).reduce((a, w) => a + w.qty, 0);
    const need = line.qty - covered - inPlan;
    if (need > 0) out.push(newWorkOrder(d, ctx, { item: item as Item, qty: need, so, line: line as SoLine, by }));
  }
  return out;
}

/** What's short for these jobs, in words: "MCCB 250 A and copper busbar" */
function shortages(d: D, ctx: Ctx, wos: WorkOrder[]): string[] {
  const s = snap(d);
  const names = new Set<string>();
  for (const w of wos) for (const n of materialCheck(s, w.id).needs) if (n.short > 0) names.add(itemOf(s, n.itemId)!.name);
  return [...names];
}

/** A won deal becomes a sales order (idempotent: the same deal never opens two orders). */
export const orderFromDeal: Recipe<{ dealId: Id }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const { erp, cfg } = o;
  const existing = erp.salesOrders.find((s) => s.dealId === i.dealId && s.status === "open");
  if (existing) return { message: `${existing.number} already exists`, id: existing.id, silent: true };
  const deal = d.deals.find((x) => x.id === i.dealId);
  if (!deal) return missing(ctx.bp.vocab.deal);
  if (deal.stage !== "won") return invalid(`Not won yet`, `Only a won ${lc(ctx.bp.vocab.deal)} becomes a sales order.`);
  const q = liveQuote(d as CrmData, deal.id);
  if (!q) return invalid(`No accepted ${lc(ctx.bp.vocab.quote)}`, `The order is built from the accepted ${lc(ctx.bp.vocab.quote)}.`);
  const lines: SoLine[] = [];
  for (const l of q.lines) {
    const item = erp.items.find((x) => x.productId === l.productId);
    if (!item) continue;
    lines.push({ ...l, id: newId(d, "sl"), itemId: item.id });
  }
  const so = addOrder(d, ctx, cfg, {
    dealId: deal.id, quoteId: q.id, accountId: deal.accountId, ownerId: deal.ownerId, source: `Won ${lc(ctx.bp.vocab.deal)} #${deal.ref}`,
    lines, placeOfSupply: q.placeOfSupply, by: "automation",
  });
  const wos = cfg.make ? planShortfall(d, ctx, so, "automation") : [];
  const short = shortages(d, ctx, wos);
  const s = snap(d);
  const buyShort = so.lines.filter((l) => itemOf(s, l.itemId)?.kind === "buy" && allocatedTo(s, l.id) < l.qty).map((l) => l.name);
  const parts = [
    `${so.number} is open in Operations, promised by ${fmtDate(so.promisedAt)}.`,
    wos.length ? `Planned ${joinList(wos.map((w) => w.number))}.` : "",
    short.length || buyShort.length ? `${plural(short.length + buyShort.length, "item")} to buy: see Purchase.` : "",
  ];
  return { message: `${so.number} created`, detail: parts.filter(Boolean).join(" "), id: so.id, undoable: true, link: { label: `Open ${so.number}`, intent: { type: "open-so", soId: so.id } } };
};

/** A direct order from an existing customer (repeat business without an opportunity). Used by the demo history. */
export const repeatOrder: Recipe<{ accountId: Id; ownerId: Id; lines: { itemId: Id; qty: number; discountPct: number }[] }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const account = d.accounts.find((a) => a.id === i.accountId);
  if (!account) return missing(ctx.bp.vocab.account);
  const lines: SoLine[] = [];
  for (const l of i.lines) {
    const item = itemOf(o.erp, l.itemId);
    const p = item?.productId ? d.products.find((x) => x.id === item.productId) : undefined;
    if (!item || !p || !(l.qty > 0)) return invalid("Check the order lines", "Every line needs a product and a quantity.");
    lines.push({ id: newId(d, "sl"), itemId: item.id, productId: p.id, name: p.name, hsn: p.hsn, unit: p.unit, qty: l.qty, price: p.price, discountPct: l.discountPct, gst: p.gst });
  }
  const so = addOrder(d, ctx, o.cfg, { dealId: null, quoteId: null, accountId: account.id, ownerId: i.ownerId, source: "Repeat PO by email", lines, placeOfSupply: account.state, by: ctx.actor.id });
  if (o.cfg.make) planShortfall(d, ctx, so, "automation");
  return { message: `${so.number} created`, id: so.id, undoable: true };
};

export const cancelOrder: Recipe<{ soId: Id; reason: string; by?: "automation" }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const so = soOf(o.erp, i.soId);
  if (!so) return missing("Sales order");
  if (i.by !== "automation") {
    const perm = opsProblem(d as CrmData, ctx.actor, "cancelSo");
    if (perm) return perm;
  }
  if (so.status !== "open") return invalid("Already cancelled", `${so.number} was cancelled earlier.`);
  const progress = orderProgress(snap(d), so.id);
  if (progress) {
    return {
      code: "rule.order_in_progress", kind: "rule", title: `${so.number} is already moving`,
      message: `${progress}. Cancelling now would leave work and money without an order.`,
      remedy: "Finish or reverse that step first.", action: { label: `Open ${so.number}`, intent: { type: "open-so", soId: so.id } },
    };
  }
  if (!i.reason.trim()) return invalid("Add a reason", "Say why the order is cancelled, for the record.");
  so.status = "cancelled";
  so.cancelledReason = i.reason.trim();
  for (const w of o.erp.workOrders) if (w.soId === so.id && w.status === "planned") w.status = "cancelled";
  emit(d, ctx, { actorId: i.by ?? ctx.actor.id, kind: "so.cancelled", entity: "so", entityId: so.id, dealId: so.dealId, summary: `Cancelled ${so.number}: ${so.cancelledReason}` });
  return { message: `${so.number} cancelled`, detail: "Planned work orders on it were cancelled too.", id: so.id, undoable: true };
};

/** Anything that makes an order hard to undo: a started job, goods packed or shipped, or money received. */
export function orderProgress(erp: ErpData, soId: Id): string | null {
  const started = erp.workOrders.find((w) => w.soId === soId && (w.status === "in_progress" || w.status === "qc" || w.status === "done"));
  if (started) return `${started.number} has started on the shop floor`;
  const ship = erp.shipments.find((s) => s.soId === soId);
  if (ship) return `${ship.number} is ${ship.status}`;
  const paid = erp.receipts.find((r) => r.soId === soId);
  if (paid) return `${paid.number} recorded ${inr(paid.amount)} from the customer`;
  return null;
}

// ---------------------------------------------------------------- production

export const planWorkOrder: Recipe<{ soLineId: Id }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const perm = opsProblem(d as CrmData, ctx.actor, "produce");
  if (perm) return perm;
  const so = o.erp.salesOrders.find((s) => s.lines.some((l) => l.id === i.soLineId));
  if (!so || so.status !== "open") return missing("Order line");
  const wos = planShortfall(d, ctx, so, ctx.actor.id);
  if (!wos.length) return { message: "Already covered", detail: "Finished stock and existing work orders cover this line.", silent: false };
  return { message: `Planned ${joinList(wos.map((w) => w.number))}`, id: wos[0].id, undoable: true };
};

export const startWorkOrder: Recipe<{ woId: Id }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const wo = o.erp.workOrders.find((w) => w.id === i.woId);
  if (!wo) return missing("Work order");
  const perm = opsProblem(d as CrmData, ctx.actor, "produce");
  if (perm) return perm;
  if (wo.status !== "planned") return invalid("Already started", `${wo.number} is past planning.`);
  const s = snap(d);
  const { needs, ready } = materialCheck(s, wo.id);
  if (!ready) {
    const short = needs.filter((n) => n.short > 0);
    const run = allocate(s);
    const openPos = s.purchaseOrders.filter((p) => (p.status === "open" || p.status === "awaiting") && p.lines.some((l) => short.some((n) => n.itemId === l.itemId)));
    const reserved = short.some((n) => n.onHand >= n.required);
    const covered = short.every((n) => (run.positions.get(n.itemId)?.onOrder ?? 0) > 0);
    return {
      code: "rule.material_short",
      kind: "rule",
      title: `${wo.number} is short of material`,
      message: `Needs ${joinList(short.map((n) => `${n.short} more ${itemOf(s, n.itemId)!.name}`))}.${reserved ? " Some of it is set aside for a job that starts earlier." : ""}`,
      remedy: covered && openPos.length ? `It's on order (${joinList(openPos.map((p) => p.number))}). Receive it, then start.` : "Raise a purchase order for the shortage, then start once it arrives.",
      action: covered && openPos.length
        ? { label: `Open ${openPos[0].number}`, intent: { type: "open-po", poId: openPos[0].id } }
        : { label: "Buy the shortage", intent: { type: "buy", itemIds: short.map((n) => n.itemId) } },
    };
  }
  for (const n of needs) move(d, ctx, { itemId: n.itemId, godown: "MS", qty: -n.required, kind: "issue", ref: wo.number, docId: wo.id });
  wo.status = "in_progress";
  wo.stage = 0;
  wo.startedAt = ctx.now;
  const item = itemOf(o.erp, wo.itemId)!;
  const so = soOf(o.erp, wo.soId);
  emit(d, ctx, { kind: "wo.started", entity: "wo", entityId: wo.id, dealId: so?.dealId ?? null, summary: `Started ${wo.number} (${qtyName(wo.qty, item)}): issued ${plural(needs.length, "material")} from main stores` });
  return { message: `Started ${wo.number}`, detail: `${plural(needs.length, "material")} issued from main stores. First station: ${wo.stages[0].name}.`, id: wo.id, undoable: true };
};

export const completeStage: Recipe<{ woId: Id }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const wo = o.erp.workOrders.find((w) => w.id === i.woId);
  if (!wo) return missing("Work order");
  const perm = opsProblem(d as CrmData, ctx.actor, "produce");
  if (perm) return perm;
  if (wo.status === "planned") {
    return { code: "rule.not_started", kind: "rule", title: `${wo.number} hasn't started`, message: "Start it first: that issues the materials to the shop floor.", remedy: "Start the work order." };
  }
  if (wo.status !== "in_progress") return invalid("Nothing to record", `${wo.number} is ${wo.status === "qc" ? "waiting for QC" : "finished"}.`);
  const item = itemOf(o.erp, wo.itemId)!;
  const so = soOf(o.erp, wo.soId);
  const st = wo.stages[wo.stage];
  st.doneAt = ctx.now;
  st.by = ctx.actor.id;
  if (wo.stage < wo.stages.length - 1) {
    wo.stage++;
    emit(d, ctx, { kind: "wo.stage", entity: "wo", entityId: wo.id, dealId: so?.dealId ?? null, summary: `${wo.number}: ${st.name} done, now at ${wo.stages[wo.stage].name}` });
    return { message: `${st.name} done`, detail: `${wo.number} moves to ${wo.stages[wo.stage].name}.`, id: wo.id, undoable: true };
  }
  // last station: off the line into QC hold, and an inspection opens
  wo.status = "qc";
  move(d, ctx, { itemId: wo.itemId, godown: "QC", qty: wo.qty, kind: "output", ref: wo.number, docId: wo.id });
  const bom = o.erp.boms.find((b) => b.itemId === wo.itemId)!;
  const insp: Inspection = {
    id: newId(d, "qc"), number: qcNumber(++o.erp.seq.qc), woId: wo.id, itemId: wo.itemId, qty: wo.qty, status: "pending",
    checks: o.cfg.routes[bom.route].checks.map((c) => ({ name: c.name, spec: c.spec, result: null, reading: "" })),
    action: null, note: "", createdAt: ctx.now, decidedAt: null, inspectorId: null,
  };
  o.erp.inspections.push(insp);
  emit(d, ctx, { kind: "wo.stage", entity: "wo", entityId: wo.id, dealId: so?.dealId ?? null, summary: `${wo.number}: ${st.name} done, ${qtyName(wo.qty, item)} moved to QC hold` });
  emit(d, ctx, { actorId: "automation", kind: "qc.created", entity: "qc", entityId: insp.id, dealId: so?.dealId ?? null, summary: `${insp.number} opened for ${wo.number}` });
  return { message: `${wo.number} is off the line`, detail: `${qtyName(wo.qty, item)} moved to QC hold. ${insp.number} is waiting for the QC inspector.`, id: wo.id, undoable: true };
};

export interface Decide {
  inspectionId: Id;
  results: { result: "pass" | "fail"; reading: string }[];
  decision: "pass" | "rework" | "scrap";
  /** Station to send a reworked batch back to */
  reworkStage?: number;
  note: string;
}

export const decideInspection: Recipe<Decide> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const insp = o.erp.inspections.find((x) => x.id === i.inspectionId);
  if (!insp) return missing("Inspection");
  const perm = opsProblem(d as CrmData, ctx.actor, "inspect");
  if (perm) return perm;
  if (insp.status !== "pending") return invalid("Already decided", `${insp.number} was ${insp.status}.`);
  if (i.results.length !== insp.checks.length) return invalid("Record every check", "Each check needs a pass or fail before you decide.");
  const failed = insp.checks.filter((_, k) => i.results[k].result === "fail").map((c) => c.name);
  if (i.decision === "pass" && failed.length) {
    return {
      code: "rule.failed_check", kind: "rule", title: "A failed check can't pass",
      message: `${joinList(failed)} failed. A batch with a failed check never reaches finished goods.`,
      remedy: "Send it back for rework, or scrap it.",
    };
  }
  if (i.decision !== "pass" && !failed.length) return invalid("Mark the failed check", "A rejection records which check failed, so the cause is on file.");
  const wo = o.erp.workOrders.find((w) => w.id === insp.woId)!;
  const item = itemOf(o.erp, insp.itemId)!;
  const so = soOf(o.erp, wo.soId);
  insp.checks.forEach((c, k) => {
    c.result = i.results[k].result;
    c.reading = i.results[k].reading.trim();
  });
  insp.decidedAt = ctx.now;
  insp.inspectorId = ctx.actor.id;
  insp.note = i.note.trim();
  const dealId = so?.dealId ?? null;

  if (i.decision === "pass") {
    insp.status = "passed";
    move(d, ctx, { itemId: item.id, godown: "QC", qty: -insp.qty, kind: "transfer", ref: insp.number, docId: insp.id });
    move(d, ctx, { itemId: item.id, godown: "FG", qty: insp.qty, kind: "transfer", ref: insp.number, docId: insp.id });
    wo.status = "done";
    wo.finishedAt = ctx.now;
    emit(d, ctx, { kind: "qc.passed", entity: "qc", entityId: insp.id, dealId, summary: `${insp.number} passed: ${qtyName(insp.qty, item)} moved to finished goods` });
    emit(d, ctx, { actorId: "automation", kind: "wo.completed", entity: "wo", entityId: wo.id, dealId, summary: `${wo.number} completed` });
    const s = snap(d);
    const ready = so && so.lines.every((l) => itemOf(s, l.itemId)?.kind === "service" || allocatedTo(s, l.id) + dispatchedQty(s, l.id) >= l.qty);
    return {
      message: `${insp.number} passed`,
      detail: `${qtyName(insp.qty, item)} moved to finished goods.${ready ? ` ${so!.number} is ready to pack.` : ""}`,
      id: insp.id,
      undoable: true,
      link: so ? { label: `Open ${so.number}`, intent: { type: "open-so", soId: so.id } } : undefined,
    };
  }

  insp.status = "rejected";
  insp.action = i.decision;
  if (i.decision === "rework") {
    const back = Math.max(0, Math.min(wo.stages.length - 1, i.reworkStage ?? wo.stages.length - 1));
    move(d, ctx, { itemId: item.id, godown: "QC", qty: -insp.qty, kind: "rework", ref: insp.number, docId: insp.id });
    wo.status = "in_progress";
    wo.stage = back;
    wo.reworks++;
    for (let k = back; k < wo.stages.length; k++) {
      wo.stages[k].doneAt = null;
      wo.stages[k].by = null;
    }
    emit(d, ctx, { kind: "qc.rejected", entity: "qc", entityId: insp.id, dealId, summary: `${insp.number} rejected (${joinList(failed)}): back to ${wo.stages[back].name} for rework` });
    emit(d, ctx, { actorId: "automation", kind: "wo.rework", entity: "wo", entityId: wo.id, dealId, summary: `${wo.number} reopened at ${wo.stages[back].name} for rework` });
    return { message: `${insp.number} sent for rework`, detail: `${wo.number} goes back to ${wo.stages[back].name}. It returns to QC when it's done again.`, id: insp.id, undoable: true };
  }
  // scrap: units go to the scrap godown, the job closes, and a replacement is planned for the order
  move(d, ctx, { itemId: item.id, godown: "QC", qty: -insp.qty, kind: "transfer", ref: insp.number, docId: insp.id });
  move(d, ctx, { itemId: item.id, godown: "RJ", qty: insp.qty, kind: "transfer", ref: insp.number, docId: insp.id });
  wo.status = "done";
  wo.finishedAt = ctx.now;
  wo.scrapped = insp.qty;
  emit(d, ctx, { kind: "qc.rejected", entity: "qc", entityId: insp.id, dealId, summary: `${insp.number} rejected (${joinList(failed)}): ${qtyName(insp.qty, item)} scrapped` });
  const repl = so && so.status === "open" ? planShortfall(d, ctx, so, "automation") : [];
  return {
    message: `${insp.number}: batch scrapped`,
    detail: `${qtyName(insp.qty, item)} moved to scrap.${repl.length ? ` Planned ${joinList(repl.map((w) => w.number))} to replace it.` : ""}`,
    id: insp.id,
    undoable: true,
  };
};

// ---------------------------------------------------------------- purchase

export interface NewPo {
  supplierId: Id;
  lines: { itemId: Id; qty: number }[];
  reason: string;
}

export const createPurchaseOrder: Recipe<NewPo> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const perm = opsProblem(d as CrmData, ctx.actor, "buy");
  if (perm) return perm;
  const sup = o.erp.suppliers.find((s) => s.id === i.supplierId);
  if (!sup) return missing("Supplier");
  const lines = i.lines.filter((l) => l.qty !== 0);
  if (!lines.length) return invalid("Add at least one item", "A purchase order needs an item and a quantity.");
  for (const l of lines) {
    const item = itemOf(o.erp, l.itemId);
    if (!item || item.kind === "make" || item.kind === "service") return invalid("Check the items", "Only bought-out items and materials go on a purchase order.");
    if (!(l.qty > 0) || !Number.isInteger(l.qty)) return invalid("Check the quantities", `Enter a whole number above zero for ${item.name}.`);
  }
  const po: PurchaseOrder = {
    id: newId(d, "po"), number: poNumber(++o.erp.seq.po), supplierId: sup.id,
    lines: lines.map((l) => {
      const item = itemOf(o.erp, l.itemId)!;
      return { id: newId(d, "pl"), itemId: item.id, qty: l.qty, rate: item.cost, gst: item.gst };
    }),
    status: "open", approval: null, reason: i.reason.trim() || "Manual order", createdBy: ctx.actor.id, createdAt: ctx.now,
    expectedAt: at(ctx.now + sup.leadDays * DAY, 11),
  };
  const value: Paise = poValue(po);
  const limit = o.cfg.purchaseLimit * 100;
  const needsApproval = ctx.actor.role !== "owner" && value > limit;
  if (needsApproval) {
    po.status = "awaiting";
    po.approval = { requestedBy: ctx.actor.id, requestedAt: ctx.now, status: "pending", approverId: null, decidedAt: null, comment: "" };
  }
  o.erp.purchaseOrders.push(po);
  emit(d, ctx, { kind: "po.created", entity: "po", entityId: po.id, dealId: null, summary: `${po.number} to ${sup.name}: ${plural(po.lines.length, "item")}, ${inr(value)} before GST (${po.reason})` });
  if (needsApproval) {
    emit(d, ctx, { kind: "po.approval_requested", entity: "po", entityId: po.id, dealId: null, summary: `${po.number} needs approval: ${inr(value, "compact")} is above the ${inr(limit, "compact")} limit` });
    return {
      message: `${po.number} sent for approval`,
      detail: `${inr(value, "compact")} is above your ${inr(limit, "compact")} limit, so the director approves it. It shows in Approvals.`,
      id: po.id, undoable: true,
    };
  }
  return {
    message: `${po.number} sent to ${sup.name}`,
    detail: `${ctx.actor.role === "owner" ? "Approved by you as director." : `Within your ${inr(limit, "compact")} limit.`} Expected ${relDay(po.expectedAt, ctx.now).toLowerCase()}.`,
    id: po.id, undoable: true,
  };
};

export const decidePurchaseOrder: Recipe<{ poId: Id; decision: "approved" | "rejected"; comment: string }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const po = o.erp.purchaseOrders.find((p) => p.id === i.poId);
  if (!po || !po.approval) return missing("Approval request");
  const perm = opsProblem(d as CrmData, ctx.actor, "approvePo");
  if (perm) return perm;
  if (po.status !== "awaiting") return invalid("Already decided", `${po.number} is ${po.status}.`);
  if (i.decision === "rejected" && !i.comment.trim()) return invalid("Add a comment", "Tell purchase why, so they can revise it.");
  const sup = o.erp.suppliers.find((s) => s.id === po.supplierId)!;
  po.approval.status = i.decision;
  po.approval.approverId = ctx.actor.id;
  po.approval.decidedAt = ctx.now;
  po.approval.comment = i.comment.trim();
  if (i.decision === "approved") {
    po.status = "open";
    po.expectedAt = at(ctx.now + sup.leadDays * DAY, 11);
    emit(d, ctx, { kind: "po.approved", entity: "po", entityId: po.id, dealId: null, summary: `Approved ${po.number} to ${sup.name}${po.approval.comment ? `: “${po.approval.comment}”` : ""}` });
    return { message: `${po.number} approved`, detail: `Sent to ${sup.name}. Expected ${relDay(po.expectedAt, ctx.now).toLowerCase()}.`, id: po.id, undoable: true };
  }
  po.status = "rejected";
  emit(d, ctx, { kind: "po.rejected", entity: "po", entityId: po.id, dealId: null, summary: `Declined ${po.number}: “${po.approval.comment}”` });
  return { message: `${po.number} declined`, detail: "Purchase will see your comment.", id: po.id, undoable: true };
};

export const cancelPurchaseOrder: Recipe<{ poId: Id; reason: string }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const po = o.erp.purchaseOrders.find((p) => p.id === i.poId);
  if (!po) return missing("Purchase order");
  const perm = opsProblem(d as CrmData, ctx.actor, "buy");
  if (perm) return perm;
  if (po.status !== "open" && po.status !== "awaiting") return invalid("Can't cancel", `${po.number} is ${po.status}.`);
  if (po.lines.some((l) => receivedQty(snap(d), l.id) > 0)) return invalid("Goods already received", `Part of ${po.number} was received, so it can't be cancelled.`);
  if (!i.reason.trim()) return invalid("Add a reason", "Say why the order is cancelled.");
  po.status = "cancelled";
  emit(d, ctx, { kind: "po.cancelled", entity: "po", entityId: po.id, dealId: null, summary: `Cancelled ${po.number}: ${i.reason.trim()}` });
  return { message: `${po.number} cancelled`, id: po.id, undoable: true };
};

export interface Receive {
  poId: Id;
  lines: { poLineId: Id; qty: number }[];
  supplierDoc: string;
}

export const receiveGoods: Recipe<Receive> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const po = o.erp.purchaseOrders.find((p) => p.id === i.poId);
  if (!po) return missing("Purchase order");
  const perm = opsProblem(d as CrmData, ctx.actor, "receive");
  if (perm) return perm;
  if (po.status === "awaiting") {
    return { code: "rule.po_unapproved", kind: "rule", title: `${po.number} isn't approved yet`, message: "Goods are received only against an approved purchase order.", remedy: "The director approves it in Approvals.", action: { label: `Open ${po.number}`, intent: { type: "open-po", poId: po.id } } };
  }
  if (po.status !== "open") return invalid("Nothing to receive", `${po.number} is ${po.status}.`);
  const s0 = snap(d);
  const take = i.lines.filter((l) => l.qty > 0);
  if (!take.length) return invalid("Enter what arrived", "Put the quantity received against at least one line.");
  for (const l of take) {
    const pl = po.lines.find((x) => x.id === l.poLineId);
    if (!pl) return missing("Order line");
    const pending = pl.qty - receivedQty(s0, pl.id);
    const item = itemOf(o.erp, pl.itemId)!;
    if (!Number.isInteger(l.qty)) return invalid("Whole numbers only", `Check the quantity for ${item.name}.`);
    if (l.qty > pending) {
      return {
        code: "rule.over_receipt", kind: "rule", title: "More than was ordered",
        message: `Only ${pending} ${item.unit.toLowerCase()} of ${item.name} ${pending === 1 ? "is" : "are"} pending on ${po.number}.`,
        remedy: "Receive what was ordered. Extra goods go back, or on a new purchase order.",
      };
    }
  }
  if (!i.supplierDoc.trim()) return invalid("Add the supplier's document", "Enter their invoice or delivery challan number, so the receipt can be matched.");
  const readyBefore = new Set(s0.workOrders.filter((w) => w.status === "planned" && materialCheck(s0, w.id).ready).map((w) => w.id));
  const sup = o.erp.suppliers.find((x) => x.id === po.supplierId)!;
  const grn = {
    id: newId(d, "gr"), number: grnNumber(++o.erp.seq.grn), poId: po.id, supplierId: po.supplierId,
    lines: take.map((l) => ({ poLineId: l.poLineId, itemId: po.lines.find((x) => x.id === l.poLineId)!.itemId, qty: l.qty })),
    supplierDoc: i.supplierDoc.trim(), receivedAt: ctx.now, by: ctx.actor.id,
  };
  o.erp.grns.push(grn);
  for (const l of grn.lines) move(d, ctx, { itemId: l.itemId, godown: "MS", qty: l.qty, kind: "receipt", ref: grn.number, docId: grn.id });
  const s1 = snap(d);
  const full = po.lines.every((pl) => receivedQty(s1, pl.id) >= pl.qty);
  if (full) po.status = "closed";
  emit(d, ctx, { kind: "grn.received", entity: "grn", entityId: grn.id, dealId: null, summary: `${grn.number}: received ${plural(grn.lines.length, "item")} on ${po.number} from ${sup.name} (${grn.supplierDoc})` });
  const nowReady = s1.workOrders.filter((w) => w.status === "planned" && !readyBefore.has(w.id) && materialCheck(s1, w.id).ready);
  return {
    message: `${grn.number} received`,
    detail: [full ? `${po.number} is complete.` : `${po.number} is partly received.`, nowReady.length ? `${joinList(nowReady.map((w) => w.number))} can start now.` : ""].filter(Boolean).join(" "),
    id: grn.id,
    undoable: true,
    link: nowReady.length ? { label: `Open ${nowReady[0].number}`, intent: { type: "open-wo", woId: nowReady[0].id } } : undefined,
  };
};

// ---------------------------------------------------------------- stock adjustments

export const requestAdjustment: Recipe<{ itemId: Id; godown: GodownId; qty: number; reason: string }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const item = itemOf(o.erp, i.itemId);
  if (!item || item.kind === "service") return missing("Item");
  const perm = opsProblem(d as CrmData, ctx.actor, "adjust");
  if (perm) return perm;
  if (!Number.isInteger(i.qty) || i.qty === 0) return invalid("Enter the difference", "A whole number: −2 if two are missing, +1 if one extra was found.");
  if (!i.reason.trim()) return invalid("Add a reason", "For example “Cycle count: 2 short in rack B4”.");
  const have = onHand(snap(d), item.id, i.godown);
  if (have + i.qty < 0) return { code: "rule.negative_stock", kind: "rule", title: "Stock can't go below zero", message: `Only ${have} ${item.unit.toLowerCase()} on hand in this godown.`, remedy: "Check the count and the godown." };
  const own = ctx.actor.role === "owner";
  const adj = {
    id: newId(d, "ad"), number: adjNumber(++o.erp.seq.adj), itemId: item.id, godown: i.godown, qty: i.qty, reason: i.reason.trim(),
    status: own ? ("approved" as const) : ("pending" as const), requestedBy: ctx.actor.id, requestedAt: ctx.now,
    decidedBy: own ? ctx.actor.id : null, decidedAt: own ? ctx.now : null, comment: own ? "Director's own correction" : "",
  };
  o.erp.adjustments.push(adj);
  const sign = i.qty > 0 ? `+${i.qty}` : `${i.qty}`;
  if (own) {
    move(d, ctx, { itemId: item.id, godown: i.godown, qty: i.qty, kind: "adjust", ref: adj.number, docId: adj.id });
    emit(d, ctx, { kind: "stock.adjusted", entity: "stock", entityId: adj.id, dealId: null, summary: `${adj.number}: ${sign} ${item.name} (${adj.reason})` });
    return { message: `${adj.number} applied`, detail: `${sign} ${item.unit.toLowerCase()} of ${item.name}. Recorded in the stock ledger.`, id: adj.id, undoable: true };
  }
  emit(d, ctx, { kind: "stock.adjust_requested", entity: "stock", entityId: adj.id, dealId: null, summary: `${adj.number} requested: ${sign} ${item.name} (${adj.reason})` });
  return { message: `${adj.number} sent for approval`, detail: "The director approves stock corrections. It shows in Approvals.", id: adj.id, undoable: true };
};

export const decideAdjustment: Recipe<{ adjustmentId: Id; decision: "approved" | "rejected"; comment: string }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const adj = o.erp.adjustments.find((a) => a.id === i.adjustmentId);
  if (!adj) return missing("Adjustment");
  const perm = opsProblem(d as CrmData, ctx.actor, "approveAdjust");
  if (perm) return perm;
  if (adj.status !== "pending") return invalid("Already decided", `${adj.number} was ${adj.status}.`);
  if (i.decision === "rejected" && !i.comment.trim()) return invalid("Add a comment", "Tell stores why, so they can recount.");
  const item = itemOf(o.erp, adj.itemId)!;
  if (i.decision === "approved" && onHand(snap(d), item.id, adj.godown) + adj.qty < 0) {
    return { code: "rule.negative_stock", kind: "rule", title: "Stock would go below zero", message: "Stock has moved since the count.", remedy: "Ask stores to recount." };
  }
  adj.status = i.decision;
  adj.decidedBy = ctx.actor.id;
  adj.decidedAt = ctx.now;
  adj.comment = i.comment.trim();
  if (i.decision === "approved") {
    move(d, ctx, { itemId: item.id, godown: adj.godown, qty: adj.qty, kind: "adjust", ref: adj.number, docId: adj.id });
    emit(d, ctx, { kind: "stock.adjusted", entity: "stock", entityId: adj.id, dealId: null, summary: `Approved ${adj.number}: ${adj.qty > 0 ? "+" : ""}${adj.qty} ${item.name}` });
    return { message: `${adj.number} approved`, detail: "The stock ledger is updated.", id: adj.id, undoable: true };
  }
  emit(d, ctx, { kind: "stock.adjust_rejected", entity: "stock", entityId: adj.id, dealId: null, summary: `Declined ${adj.number}: “${adj.comment}”` });
  return { message: `${adj.number} declined`, id: adj.id, undoable: true };
};

// ---------------------------------------------------------------- dispatch

/** What can be packed now for an order: goods covered by stock and not yet packed, plus services not yet billed. */
export function packable(erp: ErpData, soId: Id): ShipmentLine[] {
  const so = soOf(erp, soId);
  if (!so || so.status !== "open") return [];
  const run = allocate(erp);
  const out: ShipmentLine[] = [];
  for (const l of so.lines) {
    const item = itemOf(erp, l.itemId);
    if (!item) continue;
    if (item.kind === "service") {
      const billed = erp.shipments.reduce((s, sh) => s + sh.lines.filter((x) => x.soLineId === l.id).reduce((a, x) => a + x.qty, 0), 0);
      if (billed < l.qty) out.push({ soLineId: l.id, itemId: item.id, qty: l.qty - billed, godown: null });
      continue;
    }
    const ready = run.byKey.get(`so:${l.id}`) ?? 0;
    if (ready > 0) out.push({ soLineId: l.id, itemId: item.id, qty: ready, godown: pickGodown(item) });
  }
  // services alone are packed only when nothing else is left to ship, or the order is services only
  const goods = out.filter((x) => x.godown);
  const goodsLeft = so.lines.some((l) => itemOf(erp, l.itemId)?.kind !== "service" && dispatchedQty(erp, l.id) < l.qty);
  if (!goods.length && goodsLeft) return [];
  return out;
}

export const packShipment: Recipe<{ soId: Id }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const so = soOf(o.erp, i.soId);
  if (!so) return missing("Sales order");
  const perm = opsProblem(d as CrmData, ctx.actor, "pack");
  if (perm) return perm;
  if (so.status !== "open") return invalid("Order cancelled", `${so.number} was cancelled.`);
  const s = snap(d);
  const lines = packable(s, so.id);
  if (!lines.length) {
    const wo = s.workOrders.find((w) => w.soId === so.id && w.status !== "done" && w.status !== "cancelled");
    return {
      code: "rule.nothing_ready", kind: "rule", title: "Nothing is ready to pack",
      message: wo ? `${wo.number} is ${wo.status === "planned" ? "waiting to start" : wo.status === "qc" ? "waiting for QC" : `at ${wo.stages[wo.stage].name}`}. Only goods that passed QC or are in stock can be packed.` : "The goods aren't in stock yet.",
      remedy: wo ? "It can be packed once it passes QC." : "Receive the stock first.",
      action: wo ? { label: `Open ${wo.number}`, intent: { type: "open-wo", woId: wo.id } } : undefined,
    };
  }
  const count = s.shipments.filter((x) => x.soId === so.id).length + 1;
  const goods = lines.some((l) => l.godown);
  const sh: Shipment = {
    id: newId(d, "sh"), number: shipmentNumber(so, count), soId: so.id, lines, mode: goods ? "goods" : "service", status: "packed",
    packedAt: ctx.now, packedBy: ctx.actor.id, dispatchedAt: null, dispatchedBy: null, vehicle: "", driver: "", ewayBill: null, invoiceId: null,
    checkpoints: [], deliveredAt: null, receivedBy: "",
  };
  o.erp.shipments.push(sh);
  const after = snap(d);
  const remaining = so.lines.some((l) => itemOf(after, l.itemId)?.kind !== "service" && dispatchedQty(after, l.id) + packedQty(after, l.id) < l.qty);
  emit(d, ctx, { kind: "ship.packed", entity: "shipment", entityId: sh.id, dealId: so.dealId, summary: `Packed ${sh.number}: ${plural(lines.length, "line")}${remaining ? " (part shipment)" : ""}` });
  return {
    message: `Packed ${sh.number}`,
    detail: `${plural(lines.length, "line")}${remaining ? "; the rest follows when ready" : ", the full order"}. Accounts dispatches it with the invoice${goods ? " and e-way bill" : ""}.`,
    id: sh.id,
    undoable: true,
  };
};

/** Credit hold: the customer has an invoice overdue beyond the blueprint's limit, and accounts hasn't released this order. */
export function creditHold(erp: ErpData, cfg: ErpBlueprint, sellerState: string, so: Pick<SalesOrder, "accountId" | "release">, now: number) {
  if (so.release) return null;
  const over = overdueFor(erp, so.accountId, sellerState, now, cfg.holdAfterDays);
  if (!over.length) return null;
  return { invoices: over.map((x) => x.inv), amount: over.reduce((s, x) => s + x.s.outstanding, 0), days: over[0].s.daysOver };
}

export const dispatchShipment: Recipe<{ shipmentId: Id; vehicle: string; driver: string }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const sh = o.erp.shipments.find((x) => x.id === i.shipmentId);
  if (!sh) return missing("Shipment");
  const perm = opsProblem(d as CrmData, ctx.actor, "dispatch");
  if (perm) return perm;
  if (sh.status !== "packed") return invalid("Already dispatched", `${sh.number} left on ${fmtDate(sh.dispatchedAt ?? ctx.now)}.`);
  const so = soOf(o.erp, sh.soId)!;
  const hold = creditHold(snap(d), o.cfg, ctx.bp.company.state, so, ctx.now);
  if (hold) {
    return {
      code: "rule.credit_hold", kind: "rule", title: "On credit hold",
      message: `${inr(hold.amount, "compact")} is overdue from ${joinList(hold.invoices.map((x) => x.number))} (oldest ${hold.days} days). New goods wait until it's cleared.`,
      remedy: "Collect the payment, or accounts can release the hold with a reason.",
      action: { label: "Release hold", intent: { type: "release-hold", soId: so.id } },
    };
  }
  const goods = sh.mode === "goods";
  if (goods && !i.vehicle.trim()) return invalid("Add the vehicle number", "The e-way bill and the gate pass need it.");
  const s = snap(d);
  for (const l of sh.lines) {
    if (!l.godown) continue;
    if (onHand(s, l.itemId, l.godown) < l.qty) {
      return { code: "rule.stock_moved", kind: "rule", title: "Stock is no longer there", message: `${itemOf(s, l.itemId)!.name} is short in the godown since packing.`, remedy: "Recount, then pack again." };
    }
  }
  // tax invoice: raised before the goods leave (GST rule), lines at the order's prices
  const fy = fyLabel(ctx.now);
  if (o.erp.seq.invFy !== fy) {
    o.erp.seq.invFy = fy;
    o.erp.seq.inv = 0;
  }
  const lines: SoLine[] = sh.lines.map((l) => ({ ...(so.lines.find((x) => x.id === l.soLineId)! as SoLine), qty: l.qty }));
  const sellerState = ctx.bp.company.state;
  const goodsValue = docTotals({ lines: lines.filter((l) => itemOf(s, l.itemId)?.kind !== "service"), placeOfSupply: so.placeOfSupply }, sellerState).grand;
  const eway = goods && needsEwayBill(goodsValue) ? ewayNumber(o.erp.seq.inv * 7919 + d.workspace.seq.id) : null;
  const inv = {
    id: newId(d, "iv"), number: invoiceNumber(++o.erp.seq.inv, ctx.now), soId: so.id, shipmentId: sh.id, accountId: so.accountId, lines,
    placeOfSupply: so.placeOfSupply, issuedAt: ctx.now, dueAt: at(ctx.now + so.creditDays * DAY, 18), ewayBill: eway, exportedAt: null,
  };
  o.erp.invoices.push(inv);
  for (const l of sh.lines) if (l.godown) move(d, ctx, { itemId: l.itemId, godown: l.godown, qty: -l.qty, kind: "dispatch", ref: sh.number, docId: sh.id });
  const account = d.accounts.find((a) => a.id === so.accountId)!;
  sh.status = goods ? "dispatched" : "delivered";
  sh.dispatchedAt = ctx.now;
  sh.dispatchedBy = ctx.actor.id;
  sh.vehicle = goods ? i.vehicle.trim().toUpperCase() : "";
  sh.driver = goods ? i.driver.trim() : "";
  sh.ewayBill = eway;
  sh.invoiceId = inv.id;
  if (goods) {
    const r = routeFor(ctx.bp.company.city, account.city, account.state, account.state.toLowerCase() !== sellerState.toLowerCase());
    sh.checkpoints = r.checkpoints;
    sh.checkpoints[0].at = ctx.now;
  } else {
    sh.deliveredAt = ctx.now;
    sh.receivedBy = "Services: billed, delivered on site";
  }
  const total = invoiceTotals(inv, sellerState).grand;
  emit(d, ctx, { kind: "invoice.issued", entity: "invoice", entityId: inv.id, dealId: so.dealId, summary: `Raised ${inv.number} for ${inr(total)}${eway ? ` with e-way bill ${eway}` : ""}` });
  emit(d, ctx, { kind: "ship.dispatched", entity: "shipment", entityId: sh.id, dealId: so.dealId, summary: goods ? `Dispatched ${sh.number} to ${account.city} on ${sh.vehicle}` : `Billed services on ${sh.number}` });
  // automation: apply advances already received on this order
  let due = total;
  let applied = 0;
  for (const r of o.erp.receipts) {
    if (r.soId !== so.id || due <= 0) continue;
    const free = unapplied(r);
    if (free <= 0) continue;
    const use = Math.min(free, due);
    r.allocations.push({ invoiceId: inv.id, amount: use, at: ctx.now });
    due -= use;
    applied += use;
    emit(d, ctx, { actorId: "automation", kind: "payment.applied", entity: "payment", entityId: r.id, dealId: so.dealId, summary: `Applied ${inr(use)} advance (${r.number}) to ${inv.number}` });
  }
  return {
    message: goods ? `Dispatched ${sh.number}` : `Billed ${inv.number}`,
    detail: [
      `${inv.number} for ${inr(total)}.`,
      eway ? `E-way bill ${eway} (simulated).` : goods ? "No e-way bill needed (under ₹50,000)." : "",
      applied ? `Advance of ${inr(applied)} applied.` : "",
      due > 0 ? `${inr(due)} due by ${fmtDate(inv.dueAt)}.` : "Fully paid by the advance.",
      "Invoices can't be undone; corrections are made with a credit note.",
    ].filter(Boolean).join(" "),
    id: sh.id,
    link: { label: `Open ${inv.number}`, intent: { type: "open-invoice", invoiceId: inv.id } },
  };
};

/** Simulated GPS ping: the truck reaches its next checkpoint. */
export const advanceShipment: Recipe<{ shipmentId: Id }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const sh = o.erp.shipments.find((x) => x.id === i.shipmentId);
  if (!sh) return missing("Shipment");
  if (sh.status !== "dispatched") return invalid("Not on the road", `${sh.number} is ${sh.status}.`);
  const next = sh.checkpoints.find((c) => c.at === null);
  if (!next) return { message: "Already at the customer", detail: "Record the delivery when they sign.", silent: false };
  next.at = ctx.now;
  const so = soOf(o.erp, sh.soId)!;
  emit(d, ctx, { actorId: "system", kind: "ship.checkpoint", entity: "shipment", entityId: sh.id, dealId: so.dealId, summary: `${sh.number}: ${next.place} (simulated GPS)` });
  const arrived = sh.checkpoints.every((c) => c.at !== null);
  return { message: next.place, detail: arrived ? "The truck is at the customer. Record the delivery when they sign." : "Simulated GPS update.", id: sh.id, undoable: true };
};

export const confirmDelivery: Recipe<{ shipmentId: Id; receivedBy: string }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const sh = o.erp.shipments.find((x) => x.id === i.shipmentId);
  if (!sh) return missing("Shipment");
  const perm = opsProblem(d as CrmData, ctx.actor, "deliver");
  if (perm) return perm;
  if (sh.status !== "dispatched") return invalid("Nothing to confirm", `${sh.number} is ${sh.status}.`);
  if (!i.receivedBy.trim()) return invalid("Who signed?", "Enter the name on the proof of delivery.");
  for (const c of sh.checkpoints) c.at ??= ctx.now;
  sh.status = "delivered";
  sh.deliveredAt = ctx.now;
  sh.receivedBy = i.receivedBy.trim();
  const so = soOf(o.erp, sh.soId)!;
  const inv = o.erp.invoices.find((x) => x.id === sh.invoiceId);
  emit(d, ctx, { kind: "ship.delivered", entity: "shipment", entityId: sh.id, dealId: so.dealId, summary: `Delivered ${sh.number}, signed by ${sh.receivedBy}` });
  return { message: `Delivered ${sh.number}`, detail: inv ? `Signed by ${sh.receivedBy}. ${inv.number} is due ${relDay(inv.dueAt, ctx.now).toLowerCase()}.` : `Signed by ${sh.receivedBy}.`, id: sh.id, undoable: true };
};

// ---------------------------------------------------------------- money

export interface Payment {
  accountId: Id;
  /** Against an invoice; null = advance against the order */
  invoiceId: Id | null;
  soId: Id | null;
  amount: Paise;
  mode: PayMode;
  ref: string;
}

export const recordPayment: Recipe<Payment> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const perm = opsProblem(d as CrmData, ctx.actor, "pay");
  if (perm) return perm;
  if (!(i.amount > 0) || !Number.isInteger(i.amount)) return invalid("Enter the amount", "The amount received, above zero.");
  const s = snap(d);
  const inv = i.invoiceId ? s.invoices.find((x) => x.id === i.invoiceId) : undefined;
  if (i.invoiceId && !inv) return missing("Invoice");
  const soId = inv?.soId ?? i.soId;
  const so = soOf(s, soId ?? null);
  if (!inv && !so) return invalid("Pick an invoice or an order", "Money is matched to an invoice, or held as an advance on an order.");
  if (inv) {
    const due = invoiceTotals(inv, ctx.bp.company.state).grand - paidOn(s, inv.id);
    if (i.amount > due) {
      return {
        code: "rule.overpayment", kind: "rule", title: "More than is due",
        message: `${inv.number} has ${inr(due)} outstanding.`,
        remedy: "Record the due amount here, and the rest as an advance on the next order.",
      };
    }
  }
  // money on an order goes to its open invoices first (oldest first); anything left is held as an advance
  const allocations: { invoiceId: Id; amount: Paise; at: number }[] = [];
  let left = i.amount;
  const targets = inv ? [inv] : s.invoices.filter((x) => x.soId === so!.id).sort((a, b) => a.issuedAt - b.issuedAt);
  for (const t of targets) {
    const due = invoiceTotals(t, ctx.bp.company.state).grand - paidOn(s, t.id);
    if (due <= 0 || left <= 0) continue;
    const use = Math.min(due, left);
    allocations.push({ invoiceId: t.id, amount: use, at: ctx.now });
    left -= use;
  }
  const r = {
    id: newId(d, "rc"), number: rctNumber(++o.erp.seq.rct), accountId: i.accountId, soId: so?.id ?? null, amount: i.amount, mode: i.mode,
    ref: i.ref.trim() || "Not given", receivedAt: ctx.now, by: ctx.actor.id, allocations,
  };
  o.erp.receipts.push(r);
  const applied = allocations.map((a) => s.invoices.find((x) => x.id === a.invoiceId)!.number);
  emit(d, ctx, {
    kind: "payment.received", entity: "payment", entityId: r.id, dealId: so?.dealId ?? null,
    summary: `${r.number}: ${inr(r.amount)} by ${r.mode}${applied.length ? ` against ${joinList(applied)}` : ` advance on ${so!.number}`}`,
  });
  const stillDue = inv ? invoiceTotals(inv, ctx.bp.company.state).grand - paidOn(s, inv.id) - i.amount : 0;
  return {
    message: `${inr(i.amount)} received`,
    detail: inv
      ? stillDue > 0 ? `${inr(stillDue)} still due on ${inv.number}.` : `${inv.number} is fully paid.`
      : applied.length
        ? `Applied to ${joinList(applied)}${left > 0 ? `; ${inr(left)} held as an advance` : ""}.`
        : `Held as an advance on ${so!.number}; applied to its invoice at dispatch.`,
    id: r.id,
    undoable: true,
  };
};

export const releaseHold: Recipe<{ soId: Id; reason: string }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const so = soOf(o.erp, i.soId);
  if (!so) return missing("Sales order");
  const perm = opsProblem(d as CrmData, ctx.actor, "release");
  if (perm) return perm;
  if (!i.reason.trim()) return invalid("Add a reason", "For example “Customer confirmed payment by Friday, cheque in hand”.");
  so.release = { by: ctx.actor.id, at: ctx.now, reason: i.reason.trim() };
  emit(d, ctx, { kind: "so.hold_released", entity: "so", entityId: so.id, dealId: so.dealId, summary: `Released ${so.number} from credit hold: ${so.release.reason}` });
  return { message: `${so.number} released`, detail: "It can be dispatched. The reason is on the order's record.", id: so.id, undoable: true };
};

export const exportToTally: Recipe<{ invoiceIds: Id[] }> = (d, ctx, i) => {
  const o = ops(d, ctx);
  if ("code" in o) return o;
  const perm = opsProblem(d as CrmData, ctx.actor, "export");
  if (perm) return perm;
  const invs = o.erp.invoices.filter((x) => i.invoiceIds.includes(x.id) && x.exportedAt === null);
  if (!invs.length) return invalid("Nothing new to export", "These invoices were already sent to Tally.");
  for (const inv of invs) inv.exportedAt = ctx.now;
  emit(d, ctx, { kind: "invoice.exported", entity: "invoice", entityId: invs[0].id, dealId: null, summary: `Exported ${plural(invs.length, "invoice")} to Tally (simulated): ${invs.map((x) => x.number).join(", ")}` });
  return { message: `${plural(invs.length, "invoice")} exported`, detail: "The XML file is ready to import into Tally (simulated).", undoable: true };
};


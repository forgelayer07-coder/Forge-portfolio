import { describe, expect, it } from "vitest";
import { blueprintOf } from "../blueprints";
import { moveStage, type Outcome, type Recipe } from "../commands";
import { DAY, HOUR } from "../dates";
import { createWorkspace, run, upgrade } from "../platform";
import { generate, rebase } from "../seed";
import { liveQuote } from "../stages";
import type { CrmData, Id, IndustryId } from "../types";
import { paidOn, invoiceTotals } from "./billing";
import {
  advanceShipment, completeStage, confirmDelivery, createPurchaseOrder, decideInspection, decidePurchaseOrder, dispatchShipment, exportToTally,
  orderFromDeal, orderProgress, packShipment, receiveGoods, recordPayment, releaseHold, requestAdjustment, startWorkOrder,
} from "./commands";
import { ERP_INDUSTRIES, erpOf } from "./config";
import { tallyXml } from "./docs";
import { simulateOperations } from "./seed";
import {
  ageing, dispatchQueues, findDoc, invoiceRows, opsKpis, opsTasksFor, orderForDeal, orderView, productionBoard, siteSummary, stationViews,
} from "./selectors";
import { GODOWNS, lowestBalance, materialCheck, onHand, purchaseSuggestions, receivedQty } from "./stock";
import type { ErpData } from "./types";

const NOW = new Date(2026, 11, 19, 11, 20).getTime(); // Sat 19 Dec 2026, 11:20 am
const ok = (o: Outcome) => {
  if (!o.ok) throw new Error(`Expected ok, got ${o.problem.code}: ${o.problem.title}. ${o.problem.message}`);
  return o;
};
const as = (data: CrmData, userId: Id, now = NOW) => ({
  actor: data.users.find((u) => u.id === userId)!,
  now,
  bp: blueprintOf(data.workspace.industry),
});
const by = (data: CrmData, role: string) => data.users.find((u) => u.role === role)!.id;
const exec = <I,>(data: CrmData, role: string, recipe: Recipe<I>, input: I, now = NOW) => run(data, as(data, by(data, role), now), recipe, input);

const workspaces = new Map<string, CrmData>();
const ws = (industry: IndustryId, now = NOW) => {
  const k = `${industry}@${now}`;
  if (!workspaces.has(k)) workspaces.set(k, createWorkspace(industry, now));
  return workspaces.get(k)!;
};

// ---------------------------------------------------------------- the simulated history

describe("operations history", () => {
  // a full week of visitor days, so weekday alignment (Sundays, deliveries, holds) is covered
  const days = Array.from({ length: 7 }, (_, k) => NOW + k * DAY + (k % 2 ? 5 * HOUR : 0));

  for (const industry of ERP_INDUSTRIES) {
    it(`${industry}: the virtual team never breaks a rule, and every queue has something, any day of the week`, () => {
      for (const now of days) {
        const { data, problems } = simulateOperations(generate(industry, now), now);
        const e = data.erp!;
        const cfg = erpOf(industry)!;
        expect(problems).toEqual([]);
        const k = opsKpis(data, now);
        const q = dispatchQueues(data, now);
        const day = new Date(now).toDateString();
        expect([day, e.purchaseOrders.some((p) => p.status === "awaiting")]).toEqual([day, true]);
        expect([day, e.adjustments.some((a) => a.status === "pending")]).toEqual([day, true]);
        expect([day, q.packed.some((v) => v.hold)]).toEqual([day, true]);
        expect([day, q.packed.some((v) => !v.hold)]).toEqual([day, true]);
        expect([day, q.transit.length > 0]).toEqual([day, true]);
        expect([day, k.overdueCount > 0]).toEqual([day, true]);
        if (cfg.make) {
          const b = productionBoard(data, now);
          expect([day, b.running.length >= 3, b.qc.length >= 1, b.ready.length >= 1, b.short.length >= 1]).toEqual([day, true, true, true, true]);
        }
      }
    });
  }

  it("is deterministic", () => {
    const a = simulateOperations(generate("manufacturing", NOW), NOW).data;
    const b = simulateOperations(generate("manufacturing", NOW), NOW).data;
    expect(b).toEqual(a);
  });

  for (const industry of ERP_INDUSTRIES) {
    it(`${industry}: stock never went negative, documents connect, and nothing happens in the future`, () => {
      const data = ws(industry);
      const e = data.erp!;
      // stock: every item, every godown, at every point in the ledger
      for (const item of e.items) for (const g of GODOWNS) expect([item.code, g, lowestBalance(e.movements, item.id, g)]).toEqual([item.code, g, 0]);
      // references
      const ids = (xs: { id: Id }[]) => new Set(xs.map((x) => x.id));
      const accounts = ids(data.accounts);
      const deals = new Map(data.deals.map((d) => [d.id, d]));
      const sos = ids(e.salesOrders);
      const wos = ids(e.workOrders);
      const pos = ids(e.purchaseOrders);
      const items = ids(e.items);
      const invoices = ids(e.invoices);
      const shipments = ids(e.shipments);
      expect(e.salesOrders.every((s) => accounts.has(s.accountId) && (!s.dealId || deals.get(s.dealId)?.stage === "won"))).toBe(true);
      expect(e.workOrders.every((w) => !w.soId || sos.has(w.soId))).toBe(true);
      expect(e.inspections.every((i) => wos.has(i.woId))).toBe(true);
      expect(e.grns.every((g) => pos.has(g.poId))).toBe(true);
      expect(e.shipments.every((s) => sos.has(s.soId) && (!s.invoiceId || invoices.has(s.invoiceId)))).toBe(true);
      expect(e.invoices.every((i) => sos.has(i.soId) && shipments.has(i.shipmentId))).toBe(true);
      expect(e.receipts.every((r) => r.allocations.every((a) => invoices.has(a.invoiceId)))).toBe(true);
      const docs = new Set(["opening", ...[e.grns, e.workOrders, e.inspections, e.shipments, e.adjustments].flatMap((xs) => xs.map((x) => x.id))]);
      expect(e.movements.every((m) => items.has(m.itemId) && docs.has(m.docId))).toBe(true);
      // numbering: unique per document type, invoices per financial year
      for (const xs of [e.salesOrders, e.workOrders, e.purchaseOrders, e.grns, e.inspections, e.shipments, e.invoices, e.receipts, e.adjustments]) {
        const n = xs.map((x) => x.number);
        expect(new Set(n).size).toBe(n.length);
      }
      expect(e.invoices.every((i) => /^INV\/\d\d-\d\d\/\d{4}$/.test(i.number))).toBe(true);
      // quality gate: finished goods only arrive through a passed inspection (or the opening balance)
      const passed = new Set(e.inspections.filter((i) => i.status === "passed").map((i) => i.id));
      expect(e.movements.filter((m) => m.godown === "FG" && m.qty > 0).every((m) => m.kind === "opening" || (m.kind === "transfer" && passed.has(m.docId)))).toBe(true);
      // never more dispatched than ordered, never more paid than invoiced
      for (const so of e.salesOrders) {
        for (const l of so.lines) {
          const sent = e.shipments.filter((s) => s.status !== "packed").reduce((s, sh) => s + sh.lines.filter((x) => x.soLineId === l.id).reduce((a, x) => a + x.qty, 0), 0);
          expect(sent).toBeLessThanOrEqual(l.qty);
        }
      }
      for (const inv of e.invoices) expect(paidOn(e, inv.id)).toBeLessThanOrEqual(invoiceTotals(inv, data.workspace.state).grand);
      for (const r of e.receipts) expect(r.allocations.reduce((s, a) => s + a.amount, 0)).toBeLessThanOrEqual(r.amount);
      // time: the history ends now, and the ledger reads in order
      expect(data.facts.every((f) => f.at <= NOW)).toBe(true);
      expect(e.movements.every((m) => m.at <= NOW)).toBe(true);
      expect(data.facts.every((f, k) => k === 0 || data.facts[k - 1].at <= f.at)).toBe(true);
    });
  }

  it("leaves industries without operations on the CRM alone", () => {
    for (const id of ["services", "healthcare", "education", "construction", "logistics"] as const) {
      const d = createWorkspace(id, NOW);
      expect(d.erp).toBeNull();
      const o = run(d, as(d, "u1"), orderFromDeal, { dealId: d.deals.find((x) => x.stage === "won")!.id });
      expect(!o.ok && o.problem.code).toBe("ops.off");
    }
  });
});

// ---------------------------------------------------------------- rules

describe("operations rules", () => {
  const data = ws("manufacturing");
  const e = data.erp!;

  it("won't start a job without its material, and points to the fix", () => {
    const short = e.workOrders.find((w) => w.status === "planned" && !materialCheck(e, w.id).ready)!;
    const o = exec(data, "production", startWorkOrder, { woId: short.id });
    expect(!o.ok && o.problem.code).toBe("rule.material_short");
    expect(!o.ok && ["open-po", "buy"].includes(o.problem.action!.intent.type)).toBe(true);
  });

  it("issues the materials when a job starts, as movements that name the job", () => {
    const ready = e.workOrders.find((w) => w.status === "planned" && materialCheck(e, w.id).ready)!;
    const o = ok(exec(data, "production", startWorkOrder, { woId: ready.id }));
    const issued = o.data.erp!.movements.filter((m) => m.docId === ready.id && m.kind === "issue");
    expect(issued.length).toBe(materialCheck(e, ready.id).needs.length);
    expect(issued.every((m) => m.qty < 0 && m.ref === ready.number)).toBe(true);
  });

  it("lets only QC decide an inspection, and a failed check can never pass", () => {
    const insp = e.inspections.find((i) => i.status === "pending")!;
    const allPass = insp.checks.map(() => ({ result: "pass" as const, reading: "OK" }));
    const notQc = exec(data, "production", decideInspection, { inspectionId: insp.id, results: allPass, decision: "pass", note: "" });
    expect(!notQc.ok && notQc.problem.kind).toBe("perm");
    const oneFails = allPass.map((r, k) => (k === 3 ? { result: "fail" as const, reading: "Flashover" } : r));
    const pass = exec(data, "qc", decideInspection, { inspectionId: insp.id, results: oneFails, decision: "pass", note: "" });
    expect(!pass.ok && pass.problem.code).toBe("rule.failed_check");
    const rework = ok(exec(data, "qc", decideInspection, { inspectionId: insp.id, results: oneFails, decision: "rework", reworkStage: 3, note: "Busbar clearance" }));
    const wo = rework.data.erp!.workOrders.find((w) => w.id === insp.woId)!;
    expect([wo.status, wo.stage, wo.reworks]).toEqual(["in_progress", 3, 1]);
    expect(onHand(rework.data.erp!, insp.itemId, "FG")).toBe(onHand(e, insp.itemId, "FG"));
  });

  it("sends purchase orders above the officer's limit to the director, and receives only approved ones", () => {
    const sup = e.suppliers.find((s) => s.name.startsWith("Tamira"))!;
    const acb = e.items.find((i) => i.code === "RM-ACB")!;
    const o = ok(exec(data, "purchase", createPurchaseOrder, { supplierId: sup.id, lines: [{ itemId: acb.id, qty: 3 }], reason: "Test" }));
    const po = o.data.erp!.purchaseOrders.find((p) => p.id === o.done.id)!;
    expect(po.status).toBe("awaiting");
    const early = exec(o.data, "store", receiveGoods, { poId: po.id, lines: [{ poLineId: po.lines[0].id, qty: 3 }], supplierDoc: "TS/1" });
    expect(!early.ok && early.problem.code).toBe("rule.po_unapproved");
    const notOwner = exec(o.data, "purchase", decidePurchaseOrder, { poId: po.id, decision: "approved", comment: "" });
    expect(!notOwner.ok && notOwner.problem.kind).toBe("perm");
    const approved = ok(exec(o.data, "owner", decidePurchaseOrder, { poId: po.id, decision: "approved", comment: "OK" }));
    const over = exec(approved.data, "store", receiveGoods, { poId: po.id, lines: [{ poLineId: po.lines[0].id, qty: 4 }], supplierDoc: "TS/1" });
    expect(!over.ok && over.problem.code).toBe("rule.over_receipt");
    const part = ok(exec(approved.data, "store", receiveGoods, { poId: po.id, lines: [{ poLineId: po.lines[0].id, qty: 2 }], supplierDoc: "TS/1" }));
    expect(part.data.erp!.purchaseOrders.find((p) => p.id === po.id)!.status).toBe("open");
    expect(receivedQty(part.data.erp!, po.lines[0].id)).toBe(2);
  });

  it("never lets stock go below zero, and corrections need the director", () => {
    const item = e.items.find((i) => i.code === "RM-MCCB")!;
    const have = onHand(e, item.id, "MS");
    const tooMuch = exec(data, "store", requestAdjustment, { itemId: item.id, godown: "MS", qty: -(have + 1), reason: "Count" });
    expect(!tooMuch.ok && tooMuch.problem.code).toBe("rule.negative_stock");
    const asked = ok(exec(data, "store", requestAdjustment, { itemId: item.id, godown: "MS", qty: -1, reason: "Count" }));
    expect(onHand(asked.data.erp!, item.id, "MS")).toBe(have);
  });

  it("holds dispatch for a customer with an old unpaid invoice, until accounts releases it with a reason", () => {
    const held = dispatchQueues(data, NOW).packed.find((v) => v.hold)!;
    const o = exec(data, "accounts", dispatchShipment, { shipmentId: held.sh.id, vehicle: "TN 38 BX 4417", driver: "Selvam" });
    expect(!o.ok && o.problem.code).toBe("rule.credit_hold");
    expect(!o.ok && o.problem.action?.intent.type).toBe("release-hold");
    const store = exec(data, "store", releaseHold, { soId: held.so.id, reason: "Cheque in hand" });
    expect(!store.ok && store.problem.kind).toBe("perm");
    const released = ok(exec(data, "accounts", releaseHold, { soId: held.so.id, reason: "Cheque in hand, banking Monday" }));
    const sent = ok(exec(released.data, "accounts", dispatchShipment, { shipmentId: held.sh.id, vehicle: "TN 38 BX 4417", driver: "Selvam" }));
    const inv = sent.data.erp!.invoices.find((i) => i.shipmentId === held.sh.id)!;
    expect(inv.number).toMatch(/^INV\//);
    expect(sent.done.undoable).toBeFalsy(); // invoices are corrected with a credit note, never undone
  });

  it("won't take more money against an invoice than is due", () => {
    const row = invoiceRows(data, NOW).find((r) => r.status.outstanding > 0)!;
    const o = exec(data, "accounts", recordPayment, { accountId: row.inv.accountId, invoiceId: row.inv.id, soId: null, amount: row.status.outstanding + 100, mode: "NEFT", ref: "UTR" });
    expect(!o.ok && o.problem.code).toBe("rule.overpayment");
    const paid = ok(exec(data, "accounts", recordPayment, { accountId: row.inv.accountId, invoiceId: row.inv.id, soId: null, amount: row.status.outstanding, mode: "NEFT", ref: "UTR" }));
    expect(invoiceRows(paid.data, NOW).find((r) => r.inv.id === row.inv.id)!.status.key).toBe("paid");
  });

  it("keeps each role to its own work", () => {
    const sup = e.suppliers[0];
    const item = e.items.find((i) => i.supplierId === sup.id)!;
    const salesBuys = exec(data, "exec", createPurchaseOrder, { supplierId: sup.id, lines: [{ itemId: item.id, qty: 1 }], reason: "x" });
    expect(!salesBuys.ok && salesBuys.problem.kind).toBe("perm");
    const packed = dispatchQueues(data, NOW).packed.find((v) => !v.hold)!;
    const storeDispatches = exec(data, "store", dispatchShipment, { shipmentId: packed.sh.id, vehicle: "TN 1", driver: "A" });
    expect(!storeDispatches.ok && storeDispatches.problem.kind).toBe("perm");
  });
});

// ---------------------------------------------------------------- the CRM and operations together

describe("CRM and operations work as one platform", () => {
  const fresh = () => ws("manufacturing");
  const negotiation = (d: CrmData) => d.deals.find((x) => x.stage === "negotiation" && liveQuote(d, x.id))!;

  it("opens the sales order the moment a deal is won, and links to it", () => {
    const data = fresh();
    const deal = negotiation(data);
    const o = ok(run(data, as(data, "u2"), moveStage, { dealId: deal.id, to: "won" }));
    const so = orderForDeal(o.data.erp, deal.id)!;
    expect(so.status).toBe("open");
    expect(o.done.celebrate).toBe(true);
    expect(o.done.link?.intent).toEqual({ type: "open-so", soId: so.id });
    expect(o.data.facts.some((f) => f.kind === "so.created" && f.dealId === deal.id && f.actorId === "automation")).toBe(true);
    // idempotent: the same deal never opens two orders
    const again = ok(run(o.data, as(o.data, "u1"), orderFromDeal, { dealId: deal.id }));
    expect(again.data.erp!.salesOrders.filter((s) => s.dealId === deal.id).length).toBe(1);
  });

  it("cancels an untouched order when its deal is reopened, and refuses once work has started", () => {
    const data = fresh();
    const deal = negotiation(data);
    const won = ok(run(data, as(data, "u2"), moveStage, { dealId: deal.id, to: "won" })).data;
    const reopened = ok(run(won, as(won, "u2"), moveStage, { dealId: deal.id, to: "negotiation" }));
    expect(reopened.data.erp!.salesOrders.find((s) => s.dealId === deal.id)!.status).toBe("cancelled");
    // an order already moving: work started, goods shipped or money received
    const busy = data.erp!.salesOrders.find((s) => s.dealId && s.status === "open" && orderProgress(data.erp!, s.id))!;
    const refused = run(data, as(data, "u1"), moveStage, { dealId: busy.dealId!, to: "negotiation" });
    expect(!refused.ok && refused.problem.code).toBe("rule.reopen_order_moving");
  });

  it("takes a won deal all the way to paid: material, production, quality, dispatch, delivery, payment", () => {
    let data = fresh();
    let t = NOW;
    const step = <I,>(role: string, recipe: Recipe<I>, input: I) => {
      t += 20 * 60_000;
      const o = ok(exec(data, role, recipe, input, t));
      data = o.data;
      return o;
    };
    const makeProducts = new Set(data.erp!.items.filter((i) => i.kind === "make").map((i) => i.productId));
    const deal = data.deals.find((x) => x.stage === "negotiation" && liveQuote(data, x.id)?.lines.some((l) => makeProducts.has(l.productId))) ?? negotiation(data);
    step("manager", moveStage, { dealId: deal.id, to: "won" });
    const so = orderForDeal(data.erp, deal.id)!;
    const erp = () => data.erp as ErpData;

    // material: buy whatever is short, receive it (the director signs off anything waiting)
    for (let k = 0; k < 4 && orderView(data, so, t).current?.key === "material"; k++) {
      for (const po of erp().purchaseOrders.filter((p) => p.status === "awaiting")) step("owner", decidePurchaseOrder, { poId: po.id, decision: "approved", comment: "OK" });
      const bySup = new Map<Id, { itemId: Id; qty: number }[]>();
      for (const s of purchaseSuggestions(erp()).filter((x) => x.short > 0)) bySup.set(s.supplierId, [...(bySup.get(s.supplierId) ?? []), { itemId: s.itemId, qty: s.qty }]);
      for (const [supplierId, lines] of bySup) step("owner", createPurchaseOrder, { supplierId, lines, reason: "For the order" });
      for (const po of erp().purchaseOrders.filter((p) => p.status === "open")) {
        step("store", receiveGoods, { poId: po.id, lines: po.lines.map((l) => ({ poLineId: l.id, qty: l.qty - receivedQty(erp(), l.id) })).filter((l) => l.qty > 0), supplierDoc: "INV/77" });
      }
    }
    // production and quality, station by station
    for (const wo of erp().workOrders.filter((w) => w.soId === so.id)) {
      step("production", startWorkOrder, { woId: wo.id });
      while (erp().workOrders.find((w) => w.id === wo.id)!.status === "in_progress") step("production", completeStage, { woId: wo.id });
      const insp = erp().inspections.find((i) => i.woId === wo.id && i.status === "pending")!;
      step("qc", decideInspection, { inspectionId: insp.id, results: insp.checks.map(() => ({ result: "pass" as const, reading: "OK" })), decision: "pass", note: "" });
    }
    expect(orderView(data, so, t).current?.key).toBe("dispatched");
    // pack, invoice and dispatch (release a credit hold if the customer has one)
    step("store", packShipment, { soId: so.id });
    const sh = erp().shipments.find((s) => s.soId === so.id && s.status === "packed")!;
    if (orderView(data, so, t).hold) step("accounts", releaseHold, { soId: so.id, reason: "Approved by the director" });
    step("accounts", dispatchShipment, { shipmentId: sh.id, vehicle: "TN 38 BX 4417", driver: "Selvam" });
    expect(orderView(data, so, t).current?.key).toBe("transit");
    // the road (simulated GPS), then proof of delivery
    while (erp().shipments.find((s) => s.id === sh.id)!.checkpoints.some((c) => c.at === null)) step("store", advanceShipment, { shipmentId: sh.id });
    step("store", confirmDelivery, { shipmentId: sh.id, receivedBy: "Plant Head" });
    // money
    for (const inv of erp().invoices.filter((i) => i.soId === so.id)) {
      const due = invoiceTotals(inv, data.workspace.state).grand - paidOn(erp(), inv.id);
      if (due > 0) step("accounts", recordPayment, { accountId: inv.accountId, invoiceId: inv.id, soId: null, amount: due, mode: "RTGS", ref: "UTR 1" });
    }
    const v = orderView(data, so, t);
    expect(v.current).toBeNull();
    expect(v.status.label).toBe("Completed");
    expect(v.steps.every((s) => s.state === "done")).toBe(true);
    for (const kind of ["so.created", "wo.started", "qc.passed", "ship.packed", "invoice.issued", "ship.dispatched", "ship.delivered", "payment.received"]) {
      expect([kind, data.facts.some((f) => f.kind === kind && f.dealId === deal.id)]).toEqual([kind, true]);
    }
    for (const item of erp().items) for (const g of GODOWNS) expect(lowestBalance(erp().movements, item.id, g)).toBeGreaterThanOrEqual(0);
  });
});

// ---------------------------------------------------------------- read model

describe("operations read model", () => {
  const data = ws("manufacturing");
  const e = data.erp!;

  it("tracks every order with one current step, and names who acts next", () => {
    for (const so of e.salesOrders.filter((s) => s.status === "open")) {
      const v = orderView(data, so, NOW);
      const live = v.steps.filter((s) => s.state === "current" || s.state === "blocked");
      expect(live.length).toBeLessThanOrEqual(1);
      expect(v.steps[0].state).toBe("done");
    }
    const held = dispatchQueues(data, NOW).packed.find((x) => x.hold)!;
    const v = orderView(data, held.so, NOW);
    expect(v.status.label).toBe("Credit hold");
    expect(v.steps.find((s) => s.key === "dispatched")!.state).toBe("blocked");
    expect(v.next?.intent.type).toBe("release-hold");
  });

  it("drives the machines from the work orders, and shows the shop-floor board", () => {
    const st = stationViews(data, NOW);
    const running = e.workOrders.filter((w) => w.status === "in_progress");
    for (const w of running) expect(st.find((s) => s.name === w.stages[w.stage].name)!.jobs.some((j) => j.wo.id === w.id)).toBe(true);
    expect(st.filter((s) => s.state === "running").length).toBeGreaterThanOrEqual(2);
    const b = productionBoard(data, NOW);
    expect(b.running.length).toBe(running.length);
    expect(b.qc.length).toBe(e.workOrders.filter((w) => w.status === "qc").length);
  });

  it("gives every operations role something to do today", () => {
    for (const role of ["store", "purchase", "production", "qc", "accounts", "owner"]) {
      const u = data.users.find((x) => x.role === role)!;
      expect([role, opsTasksFor(data, u, NOW).length > 0]).toEqual([role, true]);
    }
    const owner = data.users.find((u) => u.role === "owner")!;
    expect(opsTasksFor(data, owner, NOW).some((t) => t.id.startsWith("approve-po:"))).toBe(true);
  });

  it("adds up: ageing equals what's to collect, and every zone has a label", () => {
    const k = opsKpis(data, NOW);
    expect(ageing(invoiceRows(data, NOW)).reduce((s, b) => s + b.amount, 0)).toBe(k.toCollect);
    expect(siteSummary(data, NOW).map((z) => z.zone)).toEqual(["receiving", "stores", "floor", "quality", "dispatch", "road", "office"]);
    expect(siteSummary(ws("trading"), NOW).map((z) => z.zone)).not.toContain("floor");
  });

  it("finds any document by its number", () => {
    const so = e.salesOrders[0];
    const inv = e.invoices[0];
    expect(findDoc(e, so.number.toLowerCase())).toEqual({ kind: "so", id: so.id, number: so.number });
    expect(findDoc(e, inv.number)?.kind).toBe("invoice");
    expect(findDoc(e, "SO-1")).toBeNull();
  });

  it("exports invoices to Tally once, as balanced vouchers", () => {
    const ids = e.invoices.filter((i) => i.exportedAt === null).slice(0, 3).map((i) => i.id);
    const o = ok(exec(data, "accounts", exportToTally, { invoiceIds: ids }));
    expect(o.data.erp!.invoices.filter((i) => ids.includes(i.id)).every((i) => i.exportedAt === NOW)).toBe(true);
    const again = exec(o.data, "accounts", exportToTally, { invoiceIds: ids });
    expect(!again.ok && again.problem.code).toBe("validation");
    const rows = e.invoices.filter((i) => ids.includes(i.id)).map((invoice) => ({ invoice, party: "Party", totals: invoiceTotals(invoice, data.workspace.state) }));
    const xml = tallyXml(rows, "Orbitek");
    for (const r of rows) expect(xml).toContain(r.invoice.number);
  });
});

// ---------------------------------------------------------------- returning visitors

describe("saved workspaces", () => {
  it("moves the whole operations history forward for a returning visitor, keeping it current", () => {
    const data = ws("manufacturing");
    const later = NOW + 3 * DAY;
    const moved = rebase(data, later);
    expect(moved.erp!.movements[5].at - data.erp!.movements[5].at).toBe(3 * DAY);
    expect(moved.erp!.salesOrders[0].promisedAt - data.erp!.salesOrders[0].promisedAt).toBe(3 * DAY);
    const titles = (d: CrmData, now: number) => opsTasksFor(d, d.users.find((u) => u.role === "store")!, now).map((x) => x.title);
    expect(titles(moved, later)).toEqual(titles(data, NOW));
  });

  it("upgrades a CRM-only workspace saved by the first version, keeping the visitor's work", () => {
    const v1 = { ...generate("manufacturing", NOW - 2 * DAY), version: 1 } as unknown as Record<string, unknown>;
    delete v1.erp;
    const up = upgrade(v1, 1, NOW)!;
    expect(up.version).toBe(2);
    expect(up.erp?.salesOrders.length).toBeGreaterThan(10);
    expect(up.workspace.anchorAt - (v1.workspace as CrmData["workspace"]).anchorAt).toBe(2 * DAY);
    expect(upgrade(null, 1, NOW)).toBeNull();
  });
});

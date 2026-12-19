import { describe, expect, it } from "vitest";
import { BLUEPRINTS, INDUSTRY_ORDER, blueprintOf } from "./blueprints";
import { parseEnquiry, sampleMessage } from "./capture";
import {
  addPromise, createEnquiry, createQuote, decideApproval, execute, issueQuote, logActivity, moveStage, qualify, requestApproval,
  updateQuote, type Ctx, type Outcome,
} from "./commands";
import { DAY, fyLabel } from "./dates";
import { inWords, inr, rupees } from "./money";
import { approvalValid, fingerprint, quoteState, quoteTotals } from "./quote";
import { approvalsFor, hasVisitorChanges, kpis, similarAccounts, stalledDeals, todayFor } from "./selectors";
import { TEAM, generate, rebase } from "./seed";
import { checkMove } from "./stages";
import type { CrmData, Quote, QuoteLine } from "./types";

const NOW = new Date(2026, 11, 18, 15, 30).getTime(); // Fri 18 Dec 2026, 3:30 pm
const bp = blueprintOf("manufacturing");
const user = (id: string) => TEAM.find((u) => u.id === id)!;
const ctx = (id: string, now = NOW): Ctx => ({ actor: user(id), now, bp });
const ok = (o: Outcome) => {
  if (!o.ok) throw new Error(`Expected ok, got ${o.problem.code}: ${o.problem.message}`);
  return o;
};

const line = (over: Partial<QuoteLine> = {}): QuoteLine => ({
  id: "l", productId: "p1", name: "Item", hsn: "8537", unit: "Nos", qty: 2, price: rupees(10000), discountPct: 0, gst: 18, ...over,
});

describe("money", () => {
  it("formats Indian grouping, lakh and crore", () => {
    expect(inr(rupees(485000))).toBe("₹4,85,000");
    expect(inr(rupees(1840000), "compact")).toBe("₹18.4 L");
    expect(inr(rupees(12500000), "compact")).toBe("₹1.25 Cr");
    expect(inr(rupees(48500), "compact")).toBe("₹48.5K");
  });
  it("writes amounts in words, Indian system", () => {
    expect(inWords(rupees(2418400))).toBe("Rupees Twenty Four Lakh Eighteen Thousand Four Hundred Only");
    expect(inWords(rupees(10000000))).toBe("Rupees One Crore Only");
  });
});

describe("GST quotation maths", () => {
  it("splits CGST/SGST inside the state and uses IGST across states", () => {
    const intra = quoteTotals({ lines: [line()], placeOfSupply: "Tamil Nadu" }, "Tamil Nadu");
    expect(intra.taxable).toBe(rupees(20000));
    expect(intra.cgst).toBe(rupees(1800));
    expect(intra.sgst).toBe(rupees(1800));
    expect(intra.igst).toBe(0);
    expect(intra.grand).toBe(rupees(23600));
    const inter = quoteTotals({ lines: [line()], placeOfSupply: "Kerala" }, "Tamil Nadu");
    expect(inter.igst).toBe(rupees(3600));
    expect(inter.cgst + inter.sgst).toBe(0);
  });
  it("computes effective discount and rounds the grand total with an explicit round-off", () => {
    const t = quoteTotals({ lines: [line({ qty: 3, price: 33333, discountPct: 7.5 })], placeOfSupply: "Tamil Nadu" }, "Tamil Nadu");
    expect(t.discountPct).toBe(7.5);
    expect(t.grand % 100).toBe(0);
    expect(t.grand - (t.taxable + t.tax)).toBe(t.roundOff);
    expect(Math.abs(t.roundOff)).toBeLessThanOrEqual(50);
  });
  it("fingerprint changes when commercial content changes", () => {
    const q = { lines: [line()], placeOfSupply: "Tamil Nadu", terms: "x", validUntilAt: NOW };
    expect(fingerprint(q)).toBe(fingerprint({ ...q }));
    expect(fingerprint({ ...q, lines: [line({ qty: 3 })] })).not.toBe(fingerprint(q));
  });
  it("labels the financial year", () => {
    expect(fyLabel(new Date(2026, 11, 18).getTime())).toBe("26-27");
    expect(fyLabel(new Date(2027, 1, 2).getTime())).toBe("26-27");
    expect(fyLabel(new Date(2027, 3, 1).getTime())).toBe("27-28");
  });
});

describe("seed data", () => {
  const data = generate("manufacturing", NOW);
  it("is deterministic", () => {
    expect(generate("manufacturing", NOW)).toEqual(data);
  });
  it("keeps references consistent", () => {
    const ids = (xs: { id: string }[]) => new Set(xs.map((x) => x.id));
    const accounts = ids(data.accounts);
    const deals = ids(data.deals);
    expect(data.deals.every((d) => accounts.has(d.accountId))).toBe(true);
    expect(data.quotes.every((q) => deals.has(q.dealId))).toBe(true);
    expect(data.activities.every((a) => !a.dealId || deals.has(a.dealId))).toBe(true);
    const numbers = data.quotes.filter((q) => q.number).map((q) => q.number);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers.every((n) => /^QT\/\d\d-\d\d\/\d{4}$/.test(n!))).toBe(true);
  });
  it("tells a useful story: due today, overdue, stalled, approvals waiting", () => {
    const t = todayFor(data, user("u2"), NOW);
    expect(t.today.length).toBeGreaterThanOrEqual(3);
    expect(stalledDeals(data, NOW).length).toBeGreaterThanOrEqual(3);
    expect(approvalsFor(data, user("u2")).length).toBeGreaterThanOrEqual(1);
    const k = kpis(data, NOW);
    expect(k.openCount).toBeGreaterThan(30);
    expect(k.wonMonthCount).toBeGreaterThanOrEqual(1);
  });
  it("works for every industry blueprint without code changes", () => {
    for (const id of INDUSTRY_ORDER) {
      const d = generate(id, NOW);
      expect(d.deals.length).toBe(66);
      expect(d.products.length).toBe(BLUEPRINTS[id].catalog.length);
      expect(d.deals.every((x) => x.value > 0)).toBe(true);
    }
  });
  it("gives people personal deals and companies business deals", () => {
    for (const id of INDUSTRY_ORDER) {
      const d = generate(id, NOW);
      const bp = BLUEPRINTS[id];
      for (const deal of d.deals) {
        const tpl = bp.deals.find((t) => t.title === deal.title);
        const kind = d.accounts.find((a) => a.id === deal.accountId)!.kind;
        if (tpl?.for) expect(`${id}: ${deal.title} for a ${kind}`).toBe(`${id}: ${deal.title} for a ${tpl.for}`);
      }
    }
  });
  it("rebases dates by whole days for a returning visitor", () => {
    const later = NOW + 3 * DAY + 2 * 3600_000;
    const moved = rebase(data, later);
    expect(moved.deals[0].createdAt - data.deals[0].createdAt).toBe(3 * DAY);
    expect(moved.workspace.anchorAt - data.workspace.anchorAt).toBe(3 * DAY);
    expect(rebase(data, NOW + 3600_000)).toBe(data);
  });
});

describe("rules and commands", () => {
  const fresh = (): CrmData => generate("manufacturing", NOW);

  function newEnquiry(data: CrmData, actor = "u3") {
    const o = ok(
      execute(data, ctx(actor), createEnquiry, {
        accountId: null, accountName: "Test Mills", kind: "company", segment: "Textiles", city: "Erode", state: "Tamil Nadu",
        contactName: "Asha Raman", contactTitle: "Plant Head", phone: "", email: "", title: "Line automation", requirement: "", source: "Website",
        estimate: rupees(500000), ownerId: "auto",
      }),
    );
    return { data: o.data, dealId: o.done.id! };
  }

  it("knows when the visitor has changed the demo (so a website link never wipes their work silently)", () => {
    for (const id of INDUSTRY_ORDER) expect(hasVisitorChanges(generate(id, NOW))).toBe(false);
    const o = ok(execute(fresh(), ctx("u3", NOW + 60_000), createEnquiry, {
      accountId: null, accountName: "Test Mills", kind: "company", segment: "Textiles", city: "Erode", state: "Tamil Nadu",
      contactName: "Asha Raman", contactTitle: "Plant Head", phone: "", email: "", title: "Line automation", requirement: "", source: "Website",
      estimate: rupees(500000), ownerId: "auto",
    }));
    expect(hasVisitorChanges(o.data)).toBe(true);
    expect(hasVisitorChanges(rebase(o.data, NOW + 5 * DAY))).toBe(true);
  });

  it("assigns new enquiries by workload and plans a first-response call", () => {
    const { data, dealId } = newEnquiry(fresh());
    const deal = data.deals.find((d) => d.id === dealId)!;
    expect(deal.stage).toBe("new");
    expect(deal.assignedReason).toMatch(/Workload/);
    expect(data.activities.some((a) => a.dealId === dealId && !a.doneAt && a.subject.includes("2 hours"))).toBe(true);
  });

  it("blocks skipping stages without the evidence, and explains the fix", () => {
    const { data, dealId } = newEnquiry(fresh());
    const deal = data.deals.find((d) => d.id === dealId)!;
    const p = checkMove(data, bp, user("u2"), deal, "proposal");
    expect(p?.code).toBe("rule.first_contact");
    expect(p?.action?.intent.type).toBe("log-activity");
  });

  it("moves a New enquiry to Contacted automatically when the first call is logged", () => {
    const { data, dealId } = newEnquiry(fresh(), "u2");
    const o = ok(execute(data, ctx("u2"), logActivity, { dealId, type: "call", subject: "Intro call", notes: "", done: true, dueAt: null }));
    const deal = o.data.deals.find((d) => d.id === dealId)!;
    expect(deal.stage).toBe("contacted");
    expect(deal.history.at(-1)!.by).toBe("automation");
    expect(o.data.facts.at(-1)!.actorId).toBe("automation");
  });

  it("requires full qualification, then a quote, and records every step in the ledger", () => {
    const created = newEnquiry(fresh(), "u2");
    const { dealId } = created;
    let data = ok(execute(created.data, ctx("u2"), logActivity, { dealId, type: "call", subject: "Intro", notes: "", done: true, dueAt: null })).data;
    const q1 = execute(data, ctx("u2"), qualify, { dealId, need: "Automation", budget: null, timeline: "", decisionMaker: "", advance: true });
    expect(q1.ok && q1.done.notice?.code).toBe("rule.qualification");
    data = ok(execute(data, ctx("u2"), qualify, { dealId, need: "Automation", budget: rupees(500000), timeline: "This quarter", decisionMaker: "Asha", advance: true })).data;
    expect(data.deals.find((d) => d.id === dealId)!.stage).toBe("qualified");
    const toNeg = execute(data, ctx("u2"), moveStage, { dealId, to: "negotiation" });
    expect(!toNeg.ok && toNeg.problem.code).toBe("rule.quote_issued");
    const lostNoReason = execute(data, ctx("u2"), moveStage, { dealId, to: "lost" });
    expect(!lostNoReason.ok && lostNoReason.problem.code).toBe("rule.lost_reason");
  });

  it("stops an executive from changing a colleague's deal, and suggests who can", () => {
    const data = fresh();
    const others = data.deals.find((d) => d.ownerId === "u4" && d.stage === "qualified")!;
    const o = execute(data, ctx("u3"), moveStage, { dealId: others.id, to: "analysis" });
    expect(!o.ok && o.problem.kind).toBe("perm");
    expect(!o.ok && o.problem.action?.intent.type).toBe("switch-user");
  });

  it("runs the discount approval flow: limit, no self-approval, pinned to content, numbered at issue", () => {
    let data = fresh();
    const deal = data.deals.find((d) => d.ownerId === "u3" && (d.stage === "qualified" || d.stage === "analysis") && !data.quotes.some((q) => q.dealId === d.id))!;
    data = ok(execute(data, ctx("u3"), createQuote, { dealId: deal.id })).data;
    const q = data.quotes.find((x) => x.dealId === deal.id && x.status === "draft")!;
    const lines = (q.lines.length ? q.lines : [line({ productId: data.products[0].id })]).map((l) => ({ ...l, discountPct: 8 }));
    data = ok(execute(data, ctx("u3"), updateQuote, { quoteId: q.id, lines })).data;

    const blocked = execute(data, ctx("u3"), issueQuote, { quoteId: q.id });
    expect(!blocked.ok && blocked.problem.code).toBe("rule.discount_limit");

    data = ok(execute(data, ctx("u3"), requestApproval, { quoteId: q.id, note: "Competitor price" })).data;
    const self = execute(data, ctx("u3"), decideApproval, { quoteId: q.id, decision: "approved", comment: "" });
    expect(!self.ok && self.problem.kind).toBe("perm");

    data = ok(execute(data, ctx("u2"), decideApproval, { quoteId: q.id, decision: "approved", comment: "OK" })).data;
    const approved = data.quotes.find((x) => x.id === q.id)! as Quote;
    expect(approvalValid(approved)).toBe(true);

    // editing after approval makes it stale
    const edited = ok(execute(data, ctx("u3"), updateQuote, { quoteId: q.id, lines: lines.map((l) => ({ ...l, qty: l.qty + 1 })) })).data;
    expect(quoteState(edited.quotes.find((x) => x.id === q.id)!).key).toBe("stale");
    expect(!execute(edited, ctx("u3"), issueQuote, { quoteId: q.id }).ok).toBe(true);

    const issued = ok(execute(data, ctx("u3"), issueQuote, { quoteId: q.id }));
    const iq = issued.data.quotes.find((x) => x.id === q.id)!;
    expect(iq.number).toMatch(/^QT\/26-27\/\d{4}$/);
    expect(issued.data.deals.find((d) => d.id === deal.id)!.stage).toBe("proposal");

    const edit = execute(issued.data, ctx("u3"), updateQuote, { quoteId: q.id, lines });
    expect(!edit.ok && edit.problem.code).toBe("rule.issued_immutable");
  });

  it("wins only against an issued quote and marks it accepted", () => {
    let data = fresh();
    const deal = data.deals.find((d) => d.stage === "negotiation" && d.ownerId === "u2")!;
    data = ok(execute(data, ctx("u2"), moveStage, { dealId: deal.id, to: "won" })).data;
    const won = data.deals.find((d) => d.id === deal.id)!;
    expect(won.stage).toBe("won");
    expect(data.quotes.some((q) => q.dealId === deal.id && q.status === "accepted")).toBe(true);
    expect(data.activities.some((a) => a.dealId === deal.id && !a.doneAt)).toBe(false);
  });

  it("records promises in both directions", () => {
    let data = fresh();
    const deal = data.deals.find((d) => d.stage === "proposal" && d.ownerId === "u2")!;
    data = ok(execute(data, ctx("u2"), addPromise, { dealId: deal.id, direction: "theirs", text: "Send PO", dueAt: NOW + DAY })).data;
    expect(data.commitments.at(-1)!.direction).toBe("theirs");
  });
});

describe("duplicate detection", () => {
  it("finds the existing customer for a variant spelling", () => {
    const data = generate("manufacturing", NOW);
    const hits = similarAccounts(data, "Nilavan Spinning Mill Pvt Ltd");
    expect(hits[0]?.account.name).toBe("Nilavan Spinning Mills");
    expect(similarAccounts(data, "Zzyzx Unrelated")).toHaveLength(0);
  });
});

describe("smart capture", () => {
  it("reads a sample message from an existing customer and flags the duplicate", () => {
    const data = generate("manufacturing", NOW);
    const bp = blueprintOf("manufacturing");
    const msg = sampleMessage(bp, data);
    const { fields, filled } = parseEnquiry(msg, bp, data);
    expect(fields.contactName).toBe("Harini Venkatesh");
    expect(fields.kind).toBe("company");
    expect(fields.accountName && fields.accountName.length).toBeGreaterThan(3);
    expect(fields.email).toMatch(/@.+\.example$/);
    expect(fields.phone).toMatch(/^\+91/);
    expect(fields.requirement).toMatch(/ × /);
    expect(fields.estimate).toBeGreaterThan(0);
    expect(fields.source).toBeTruthy();
    expect(fields.title).toBeTruthy();
    expect(filled.length).toBeGreaterThanOrEqual(8);
    const dup = similarAccounts(data, fields.accountName!, fields.email);
    expect(dup.length).toBeGreaterThan(0);
  });

  it("handles person accounts (healthcare) and every industry's sample", () => {
    for (const id of INDUSTRY_ORDER) {
      const data = generate(id, NOW);
      const bp = blueprintOf(id);
      const { fields } = parseEnquiry(sampleMessage(bp, data), bp, data);
      expect(fields.contactName, id).toBeTruthy();
      expect(fields.accountName, id).toBeTruthy();
      expect(fields.requirement, id).toBeTruthy();
      expect(fields.title, id).toBeTruthy();
      expect(similarAccounts(data, fields.accountName!, fields.email).length, id).toBeGreaterThan(0);
    }
  });

  it("parses free text without quantities", () => {
    const data = generate("trading", NOW);
    const bp = blueprintOf("trading");
    const { fields } = parseEnquiry("Dear team,\nWe are looking for LED panel lights for our new office in Madurai. Budget about 2.5 lakhs.\nRegards,\nSuresh Kumar\nKaveri Exports Pvt. Ltd.", bp, data);
    expect(fields.contactName).toBe("Suresh Kumar");
    expect(fields.accountName).toBe("Kaveri Exports Pvt. Ltd.");
    expect(fields.city).toBe("Madurai");
    expect(fields.estimate).toBe(rupees(250000));
    expect(fields.requirement).toMatch(/looking for LED panel lights/);
  });
});


/**
 * Deterministic demo data. The same industry + seed always produces the same workspace, with every date relative to
 * "now" so the demo always looks current: some follow-ups overdue, several due today, deals won this month.
 * Everything is fictional; phone numbers are masked and emails use the reserved .example domain.
 */
import { blueprintOf, type Blueprint, type CatalogItem } from "./blueprints";
import { DAY, HOUR, MIN, at, fyLabel, startOfDay, startOfMonth } from "./dates";
import { rupees } from "./money";
import { DISCOUNT_LIMIT } from "./policy";
import { fingerprint, quoteNumber, quoteTotals } from "./quote";
import { OPEN_STAGES, STAGE_ORDER } from "./stages";
import type {
  Account, Activity, ActivityType, Commitment, Contact, CrmData, Deal, Fact, Id, IndustryId, Millis, Product, Quote,
  QuoteLine, StageId, User,
} from "./types";

export const TEAM: User[] = [
  { id: "u1", name: "Priya Nair", first: "Priya", initials: "PN", role: "owner", title: "Director", hue: 0 },
  { id: "u2", name: "Karthik Subramanian", first: "Karthik", initials: "KS", role: "manager", title: "Sales manager", hue: 1 },
  { id: "u3", name: "Divya Krishnan", first: "Divya", initials: "DK", role: "exec", title: "Sales executive", hue: 2 },
  { id: "u4", name: "Rahul Menon", first: "Rahul", initials: "RM", role: "exec", title: "Sales executive", hue: 3 },
  { id: "u5", name: "Sneha Iyer", first: "Sneha", initials: "SI", role: "exec", title: "Inside sales", hue: 4 },
  { id: "u6", name: "Arun Prakash", first: "Arun", initials: "AP", role: "ops", title: "Sales operations", hue: 5 },
];
export const DEFAULT_ACTOR: Id = "u2";

/** mulberry32: small, fast, deterministic PRNG */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    range: (min: number, max: number) => min + next() * (max - min),
    pick: <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)],
    chance: (p: number) => next() < p,
    weighted: <T,>(xs: readonly (readonly [T, number])[]): T => {
      const total = xs.reduce((s, [, w]) => s + w, 0);
      let r = next() * total;
      for (const [x, w] of xs) {
        r -= w;
        if (r <= 0) return x;
      }
      return xs[xs.length - 1][0];
    },
  };
}
type Rng = ReturnType<typeof makeRng>;

export const strHash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
};

const FIRST = ["Arjun", "Bala", "Chitra", "Dinesh", "Esther", "Ganesh", "Hari", "Indira", "Jayanth", "Kumar", "Latha", "Mohan", "Nandini", "Pradeep", "Ravi", "Saranya", "Thomas", "Usha", "Vignesh", "Yamini", "Abdul", "Brinda", "Gokul", "Kavya", "Manoj", "Nisha", "Rajesh", "Shalini", "Senthil", "Ayesha"];
const LAST = ["Raman", "Natarajan", "Pillai", "Menon", "Reddy", "Kumar", "Joseph", "Iyer", "Shankar", "Rao", "Gupta", "Nair", "Babu", "Fernandes", "Hegde", "Chandran", "Sekar", "Varma"];

const SELLERS: (readonly [Id, number])[] = [["u2", 24], ["u3", 30], ["u4", 26], ["u5", 14], ["u1", 6]];
const PLAN: [StageId, number][] = [
  ["new", 7], ["contacted", 7], ["qualified", 8], ["analysis", 7], ["proposal", 8], ["negotiation", 6], ["won", 16], ["lost", 7],
];
const TIMELINES = ["This month", "Within 6 weeks", "This quarter", "Next quarter"];

const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "").slice(0, 18);
const maskPhone = (r: Rng) => `+91 9${r.int(0, 9)}${r.int(0, 9)}•• ••${r.int(100, 999)}`;

const UNIT_QTY: Record<string, [number, number, number]> = {
  "Sq ft": [2000, 20000, 500], Rft: [200, 1200, 50], Point: [80, 400, 10], Person: [40, 300, 10], Pallet: [200, 900, 50],
  Drop: [1000, 6000, 500], Trip: [6, 40, 1], Month: [6, 12, 6], Sprint: [3, 8, 1], Tonne: [20, 200, 10], Metre: [200, 2000, 100],
  Coil: [20, 200, 10], Day: [3, 12, 1], Bathroom: [2, 24, 1], Room: [1, 12, 1], Eye: [1, 2, 1], Year: [1, 1, 1],
  Student: [1, 2, 1], Package: [1, 1, 1], Lot: [1, 1, 1], Licence: [1, 2, 1], Batch: [1, 3, 1], Kit: [2, 10, 1], Pack: [1, 4, 1],
  Set: [1, 6, 1], Course: [1, 3, 1], Family: [1, 1, 1], Visit: [4, 12, 1], Engagement: [1, 1, 1], Project: [1, 1, 1], Order: [1, 1, 1],
};

function qtyFor(r: Rng, item: CatalogItem, person: boolean): number {
  let [min, max, step] = UNIT_QTY[item.unit] ?? [1, 1, 1];
  if (item.unit === "Nos") {
    [min, max, step] =
      item.price < 1000 ? [20, 200, 10] : item.price < 5000 ? [10, 80, 5] : item.price < 60000 ? [2, 12, 1] : item.price < 200000 ? [1, 4, 1] : [1, 2, 1];
  }
  let q = Math.round(r.int(min, max) / step) * step || min;
  if (person && item.unit !== "Sq ft") q = Math.min(q, item.unit === "Room" || item.unit === "Bathroom" ? 4 : 2);
  return Math.max(1, q);
}

/** Shift every date (keys ending in "At", and "at") by delta ms. Used to keep a returning visitor's demo current. */
export function shiftDates<T>(value: T, delta: number): T {
  if (Array.isArray(value)) return value.map((v) => shiftDates(v, delta)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = typeof v === "number" && (k === "at" || k.endsWith("At")) ? v + delta : shiftDates(v, delta);
    }
    return out as T;
  }
  return value;
}

/** If the workspace was generated on an earlier day, move all dates forward by whole days. */
export function rebase(data: CrmData, now: Millis): CrmData {
  const days = Math.round((startOfDay(now) - startOfDay(data.workspace.anchorAt)) / DAY);
  if (days < 1) return data;
  return shiftDates(data, days * DAY);
}

interface Ctx {
  r: Rng;
  bp: Blueprint;
  now: Millis;
  n: Record<string, number>;
  facts: Fact[];
}
const nid = (c: Ctx, p: string) => `${p}${(c.n[p] = (c.n[p] ?? 0) + 1)}`;
const fact = (c: Ctx, f: Omit<Fact, "id">) => c.facts.push({ id: nid(c, "f"), ...f });
/** A plausible working-hours time on the day of t */
const workTime = (r: Rng, t: Millis) => at(t, r.int(9, 17), r.pick([0, 15, 30, 45]));

export function generate(industry: IndustryId, now: Millis, seed = 7): CrmData {
  const bp = blueprintOf(industry);
  const r = makeRng(strHash(industry) ^ seed);
  const c: Ctx = { r, bp, now, n: {}, facts: [] };
  const today = startOfDay(now);
  const v = bp.vocab;

  // ---- catalogue
  const products: Product[] = bp.catalog.map((it) => ({
    id: nid(c, "p"), code: it.code, name: it.name, category: it.category, unit: it.unit,
    price: rupees(it.price), gst: it.gst, hsn: it.hsn, active: true,
  }));
  const byCode = new Map(products.map((p) => [p.code, p]));
  const itemByCode = new Map(bp.catalog.map((it) => [it.code, it]));

  // ---- accounts + contacts
  const accounts: Account[] = [];
  const contacts: Contact[] = [];
  for (const seedRow of bp.accounts) {
    const [name, segment, city, state] = seedRow;
    const person = seedRow.length === 6;
    const a: Account = {
      id: nid(c, "a"), name, segment, city, state, kind: person ? "person" : "company",
      ownerId: r.weighted(SELLERS), createdAt: today - r.int(60, 540) * DAY,
    };
    accounts.push(a);
    if (person) {
      const full = seedRow[5];
      const [f, ...rest] = full.split(" ");
      contacts.push({
        id: nid(c, "c"), accountId: a.id, name: full, title: bp.personTitle,
        phone: maskPhone(r), email: `${slug(f)}.${slug(rest.join(" ") || "home")}@mail.example`, primary: true,
      });
    } else {
      const used = new Set<string>();
      for (let i = 0; i < 2; i++) {
        let fn = r.pick(FIRST);
        while (used.has(fn)) fn = r.pick(FIRST);
        used.add(fn);
        const ln = r.pick(LAST);
        contacts.push({
          id: nid(c, "c"), accountId: a.id, name: `${fn} ${ln}`, title: i === 0 ? bp.contactTitles[0] : r.pick(bp.contactTitles.slice(1)),
          phone: maskPhone(r), email: `${fn.toLowerCase()}@${slug(name)}.example`, primary: i === 0,
        });
      }
      // titles: make the primary contact the most senior-sounding one for decision maker text
      const prim = contacts[contacts.length - 2];
      prim.title = r.pick(bp.contactTitles.slice(0, 3));
    }
  }
  const primaryContact = (accountId: Id) => contacts.find((x) => x.accountId === accountId && x.primary)!;

  // ---- deals (threads)
  const deals: Deal[] = [];
  const activities: Activity[] = [];
  const commitments: Commitment[] = [];
  const quotes: Quote[] = [];
  const templateLines = new Map<Id, { product: Product; qty: number }[]>();

  const stalledPick = new Set<number>();
  // choose which open-board deals are stalled (deterministic positions)
  [2, 5, 9, 14, 20].forEach((i) => stalledPick.add(i));
  let boardIdx = 0;

  for (const [stage, count] of PLAN) {
    for (let i = 0; i < count; i++) {
      const account = r.pick(accounts);
      const person = account.kind === "person";
      const fits = bp.deals.filter((t) => !t.for || t.for === account.kind);
      const tpl = r.pick(fits.length ? fits : bp.deals);
      const lines = tpl.items.map((code) => {
        const [k, fixed] = code.split(":");
        const product = byCode.get(k)!;
        return { product, qty: fixed ? Number(fixed) : qtyFor(r, itemByCode.get(k)!, person) };
      });
      const gross = lines.reduce((s, l) => s + l.product.price * l.qty, 0);
      const estimate = Math.max(rupees(1000), Math.round(gross / rupees(1000)) * rupees(1000));

      const ownerId = account.ownerId && r.chance(0.55) ? account.ownerId : r.weighted(SELLERS);
      const owner = TEAM.find((u) => u.id === ownerId)!;
      const contact = primaryContact(account.id);

      const isBoard = ["qualified", "analysis", "proposal", "negotiation"].includes(stage);
      const stalled = isBoard && stalledPick.has(boardIdx);
      if (isBoard) boardIdx++;
      /** stalled deals went quiet 11-19 days ago */
      const quietAt = workTime(r, today - r.int(11, 19) * DAY);

      // ---- timing
      const stIdx = STAGE_ORDER.indexOf(stage);
      let createdAt: Millis;
      let closedAt: Millis | null = null;
      let lastOpen: StageId = stage; // last open stage reached
      if (stage === "won") {
        // spread over the last ~6 months, with a few this month
        const daysAgo = i < 4 ? r.int(0, Math.max(0, new Date(now).getDate() - 1)) : r.int(8, 175);
        closedAt = workTime(r, today - daysAgo * DAY);
        createdAt = closedAt - r.int(18, 70) * DAY;
        lastOpen = "negotiation";
      } else if (stage === "lost") {
        closedAt = workTime(r, today - r.int(3, 170) * DAY);
        createdAt = closedAt - r.int(10, 50) * DAY;
        lastOpen = r.pick(["contacted", "qualified", "analysis", "proposal", "negotiation"] as StageId[]);
      } else {
        const ageDays: Record<string, [number, number]> = {
          new: [0, 2], contacted: [2, 9], qualified: [6, 24], analysis: [10, 35], proposal: [14, 45], negotiation: [20, 60],
        };
        const [mn, mx] = ageDays[stage];
        createdAt = stage === "new" ? now - r.int(1, mx * 24 + 6) * HOUR - r.int(0, 59) * MIN : workTime(r, today - r.int(mn, mx) * DAY);
        if (stalled) createdAt = workTime(r, today - r.int(28, 46) * DAY);
      }

      const path = OPEN_STAGES.slice(0, OPEN_STAGES.indexOf(lastOpen) + 1);
      const endOpen =
        closedAt ??
        (stage === "new"
          ? createdAt
          : stalled
            ? createdAt + (quietAt - createdAt) * r.range(0.7, 0.9)
            : Math.min(now - 2 * HOUR, createdAt + (now - createdAt) * r.range(0.55, 0.9)));
      const history = path.map((s, k) => ({
        stage: s,
        at: k === 0 ? createdAt : Math.round(createdAt + ((endOpen - createdAt) * k) / Math.max(1, path.length - (closedAt ? 0 : 1))),
        by: ownerId as Id | "automation",
      }));
      if (closedAt) history.push({ stage, at: closedAt, by: ownerId });
      // keep history strictly increasing and before closedAt
      for (let k = 1; k < history.length; k++) if (history[k].at <= history[k - 1].at) history[k].at = history[k - 1].at + HOUR;

      const qualifiedReached = stIdx >= 2 || (closedAt !== null && OPEN_STAGES.indexOf(lastOpen) >= 2);
      const budget = Math.round((estimate * r.range(0.9, 1.25)) / rupees(10000)) * rupees(10000);

      const deal: Deal = {
        id: nid(c, "d"),
        ref: 0,
        title: tpl.title,
        accountId: account.id,
        contactId: contact.id,
        ownerId,
        stage,
        value: estimate,
        source: r.pick(bp.sources),
        requirement: lines.map((l) => `${l.qty} × ${l.product.name}`).join("; "),
        qualification: qualifiedReached
          ? { need: tpl.title, budget, timeline: r.pick(TIMELINES), decisionMaker: `${contact.name}, ${contact.title}` }
          : { need: stage === "contacted" && r.chance(0.6) ? tpl.title : "", budget: stage === "contacted" && r.chance(0.4) ? budget : null, timeline: "", decisionMaker: "" },
        assignedReason:
          account.ownerId === ownerId
            ? `Existing relationship: ${owner.first} manages ${account.name}`
            : r.pick([
                `Round-robin: next in rotation`,
                `Territory: ${account.city} is covered by ${owner.first}`,
                `Workload: ${owner.first} had the fewest open ${v.deals.toLowerCase()}`,
              ]),
        createdAt,
        stageEnteredAt: history[history.length - 1].at,
        lastActivityAt: createdAt,
        expectedCloseAt: closedAt ?? workTime(r, today + r.int(...({ new: [30, 75], contacted: [25, 60], qualified: [20, 50], analysis: [15, 40], proposal: [7, 30], negotiation: [2, 18] } as Record<string, [number, number]>)[stage]) * DAY),
        closedAt,
        lostReason: stage === "lost" ? r.pick(bp.lostReasons) : null,
        history,
        rev: 1,
      };
      if (stalled && r.chance(0.6)) deal.expectedCloseAt = workTime(r, today - r.int(2, 8) * DAY);
      deals.push(deal);
      templateLines.set(deal.id, lines);

      // ---- activities along the journey
      const act = (type: ActivityType, subject: string, when: Millis, done: boolean, notes = "") => {
        // most completed touchpoints were planned first; ~15% of those were done late (feeds "follow-ups on time")
        const planned = done && type !== "note" && r.chance(0.7);
        const dueAt = done ? (planned ? (r.chance(0.15) ? when - r.int(1, 3) * DAY : when - r.int(0, 90) * MIN) : null) : when;
        const a: Activity = {
          id: nid(c, "t"), dealId: deal.id, accountId: account.id, type, subject, notes, ownerId,
          createdAt: done ? (dueAt ? dueAt - r.int(1, 3) * DAY : when) : Math.min(when, now) - r.int(1, 3) * DAY, dueAt, doneAt: done ? when : null,
        };
        activities.push(a);
        return a;
      };
      const stepSubject: Partial<Record<StageId, [ActivityType, string][]>> = {
        contacted: [["call", "Intro call"], ["whatsapp", "Shared brochure on WhatsApp"], ["call", "First call, understood the need"]],
        qualified: [["meeting", "Requirement discussion"], ["call", "Budget and timeline check"]],
        analysis: [["visit", bp.visit], ["meeting", "Technical walkthrough"], ["email", "Sent detailed requirement summary"]],
        proposal: [["email", `Sent ${v.quote.toLowerCase()}`], ["whatsapp", `Shared ${v.quote.toLowerCase()} PDF on WhatsApp`]],
        negotiation: [["meeting", "Commercial negotiation"], ["call", "Discussed payment terms"]],
      };
      let last = createdAt;
      for (let k = 1; k < history.length; k++) {
        const h = history[k];
        const opts = stepSubject[h.stage === "won" || h.stage === "lost" ? "negotiation" : h.stage];
        if (!opts) continue;
        const [type, subject] = r.pick(opts);
        const when = Math.max(createdAt + HOUR, h.at - r.int(1, 20) * HOUR);
        if (when > now) continue;
        act(type, subject, when, true);
        last = Math.max(last, when);
      }
      if (!stalled && r.chance(0.5) && isBoard) {
        const when = Math.min(now - HOUR, last + r.int(1, 4) * DAY);
        if (when > last) {
          act("note", r.pick(["Customer compared two options", "Decision expected after internal review", "Asked for references", "Prefers phased delivery"]), when, true);
          last = when;
        }
      }
      if (stalled) {
        // stalled: the last touch was quietAt and no next step is planned
        act("call", "Follow-up call, no decision yet", quietAt, true);
        last = Math.max(last, quietAt);
      } else if (!closedAt) {
        // the next planned step: some overdue, many today, the rest this week
        const bucket = r.weighted([["overdue", 22], ["today", 38], ["soon", 40]] as const);
        const due =
          bucket === "overdue" ? workTime(r, today - r.int(1, 3) * DAY) : bucket === "today" ? at(today, r.int(9, 18), r.pick([0, 30])) : workTime(r, today + r.int(1, 7) * DAY);
        const next: Record<string, [ActivityType, string][]> = {
          new: [["call", "Call within 2 hours (first response)"], ["call", "Intro call"]],
          contacted: [["call", "Qualification call"], ["meeting", "Requirement meeting"]],
          qualified: [["visit", bp.visit], ["meeting", "Requirement deep-dive"]],
          analysis: [["task", `Prepare ${v.quote.toLowerCase()}`], ["call", "Clarify open questions"]],
          proposal: [["call", `Follow up on ${v.quote.toLowerCase()}`], ["meeting", `${v.quote} walkthrough`]],
          negotiation: [["call", "Negotiation follow-up"], ["meeting", "Closing meeting"]],
        };
        const [type, subject] = r.pick(next[stage]);
        act(type, subject, stage === "new" ? Math.max(due, createdAt + 2 * HOUR) : due, false);
      }
      deal.lastActivityAt = last;
    }
  }

  // ensure the default user and the executive have a full Today (3+ due today)
  for (const uid of ["u2", "u3"]) {
    const mineToday = activities.filter((a) => a.ownerId === uid && !a.doneAt && a.dueAt && startOfDay(a.dueAt) === today).length;
    const candidates = deals.filter((d) => d.ownerId === uid && OPEN_STAGES.includes(d.stage) && d.stage !== "new");
    for (let k = mineToday; k < 3 && candidates.length; k++) {
      const d = candidates[k % candidates.length];
      activities.push({
        id: nid(c, "t"), dealId: d.id, accountId: d.accountId, type: "call", subject: "Follow-up call", notes: "", ownerId: uid,
        createdAt: today - DAY, dueAt: at(today, 11 + k * 2, 30), doneAt: null,
      });
    }
  }

  // refs in creation order
  [...deals].sort((a, b) => a.createdAt - b.createdAt).forEach((d, i) => (d.ref = 1001 + i));

  // ---- quotations
  const sellerState = bp.company.state;
  const makeLines = (dealId: Id, discountPct: number): QuoteLine[] =>
    templateLines.get(dealId)!.map(({ product, qty }) => ({
      id: nid(c, "l"), productId: product.id, name: product.name, hsn: product.hsn, unit: product.unit, qty, price: product.price,
      discountPct, gst: product.gst,
    }));
  const addQuote = (d: Deal, version: number, status: Quote["status"], createdAt: Millis, discount: number, issued: boolean): Quote => {
    const acct = accounts.find((a) => a.id === d.accountId)!;
    const q: Quote = {
      id: nid(c, "q"), dealId: d.id, accountId: d.accountId, version, number: null, status, lines: makeLines(d.id, discount),
      placeOfSupply: acct.state, terms: bp.terms, validUntilAt: createdAt + 30 * DAY, createdBy: d.ownerId, createdAt,
      updatedAt: createdAt, issuedAt: issued ? createdAt + r.int(1, 5) * HOUR : null, approval: null,
    };
    const owner = TEAM.find((u) => u.id === d.ownerId)!;
    const tot = quoteTotals(q, sellerState);
    if (tot.discountPct > DISCOUNT_LIMIT[owner.role]) {
      const approver = tot.discountPct > DISCOUNT_LIMIT.manager || owner.id === "u2" ? "u1" : "u2";
      q.approval = {
        status: "approved", requestedBy: owner.id, requestedAt: createdAt - 6 * HOUR, note: "Competitive situation, long-term account",
        discountPct: tot.discountPct, hash: fingerprint(q), approverId: approver, decidedAt: createdAt - 2 * HOUR, comment: "Approved. Hold this price for 30 days.",
      };
    }
    quotes.push(q);
    return q;
  };

  for (const d of deals) {
    const reachedProposal =
      d.stage === "proposal" || d.stage === "negotiation" || d.stage === "won" ||
      (d.stage === "lost" && (d.history.some((h) => h.stage === "proposal")));
    if (!reachedProposal) continue;
    const propAt = d.history.find((h) => h.stage === "proposal")!.at - 3 * HOUR;
    const negAt = d.history.find((h) => h.stage === "negotiation")?.at;
    const twoVersions = !!negAt && r.chance(0.55);
    const finalStatus: Quote["status"] = d.stage === "won" ? "accepted" : d.stage === "lost" ? "declined" : "issued";
    const d1 = r.pick([0, 0, 2, 3, 5]);
    const v1 = addQuote(d, 1, twoVersions ? "superseded" : finalStatus, propAt, d1, true);
    let finalQ = v1;
    if (twoVersions && negAt) finalQ = addQuote(d, 2, finalStatus, negAt - 2 * HOUR, Math.min(10, d1 + r.pick([2, 3, 4, 5])), true);
    d.value = quoteTotals(finalQ, sellerState).taxable;
  }

  // drafts: one awaiting approval (executive asked for more than 5%), one ready to issue
  const analysis = deals.filter((d) => d.stage === "analysis");
  const pendingDeal = analysis.find((d) => d.ownerId === "u3") ?? analysis.find((d) => d.ownerId !== "u2");
  if (pendingDeal) {
    pendingDeal.ownerId = "u3";
    for (const a of activities) if (a.dealId === pendingDeal.id && !a.doneAt) a.ownerId = "u3";
    const q = addQuote(pendingDeal, 1, "draft", now - 5 * HOUR, 9, false);
    q.createdBy = "u3";
    q.approval = {
      status: "pending", requestedBy: "u3", requestedAt: now - 3 * HOUR, note: "Customer has a competing quote about 8% lower. Repeat customer, two more sites planned.",
      discountPct: quoteTotals(q, sellerState).discountPct, hash: fingerprint(q), approverId: null, decidedAt: null, comment: "",
    };
    pendingDeal.value = quoteTotals(q, sellerState).taxable;
  }
  const readyDeal = analysis.find((d) => d !== pendingDeal && d.ownerId !== "u3");
  if (readyDeal) {
    const q = addQuote(readyDeal, 1, "draft", now - 26 * HOUR, 3, false);
    readyDeal.value = quoteTotals(q, sellerState).taxable;
  }

  // numbers in issue order, per financial year (continuing from earlier quotes not in the demo)
  const fyCount = new Map<string, number>();
  for (const q of quotes.filter((x) => x.issuedAt !== null).sort((a, b) => a.issuedAt! - b.issuedAt!)) {
    const fy = fyLabel(q.issuedAt!);
    const n = (fyCount.get(fy) ?? 23) + 1;
    fyCount.set(fy, n);
    q.number = quoteNumber(n, q.issuedAt!);
  }
  const curFy = fyLabel(now);

  // ---- promises (commitments), both directions
  const promiseDeals = deals.filter((d) => ["qualified", "analysis", "proposal", "negotiation"].includes(d.stage));
  promiseDeals.forEach((d, i) => {
    if (i % 3 === 2) return;
    const dir = i % 2 === 0 ? "ours" : "theirs";
    const text = r.pick(bp.promises[dir]);
    const due = i % 5 === 0 ? workTime(r, today - r.int(1, 3) * DAY) : i % 5 === 1 ? at(today, 17, 0) : workTime(r, today + r.int(1, 6) * DAY);
    commitments.push({
      id: nid(c, "m"), dealId: d.id, accountId: d.accountId, direction: dir, text, ownerId: d.ownerId,
      createdAt: Math.min(due, now) - r.int(2, 6) * DAY, dueAt: due, status: "open", closedAt: null,
    });
    if (i % 4 === 1) {
      // an earlier promise on the same thread, already kept
      const kd = workTime(r, today - r.int(5, 12) * DAY);
      commitments.push({
        id: nid(c, "m"), dealId: d.id, accountId: d.accountId, direction: dir === "ours" ? "theirs" : "ours",
        text: r.pick(bp.promises[dir === "ours" ? "theirs" : "ours"]), ownerId: d.ownerId, createdAt: kd - 3 * DAY, dueAt: kd,
        status: i % 8 === 5 ? "broken" : "kept", closedAt: kd - r.int(1, 20) * HOUR,
      });
    }
  });

  // ---- ledger: what happened, in order
  const userName = (id: Id) => TEAM.find((u) => u.id === id)?.first ?? "Someone";
  for (const d of deals) {
    const acct = accounts.find((a) => a.id === d.accountId)!;
    fact(c, { at: d.createdAt, actorId: "system", kind: "deal.created", entity: "deal", entityId: d.id, dealId: d.id, summary: `${v.enquiry} from ${acct.name} via ${d.source}: ${d.title}` });
    fact(c, { at: d.createdAt + MIN, actorId: "automation", kind: "deal.assigned", entity: "deal", entityId: d.id, dealId: d.id, summary: `Assigned to ${userName(d.ownerId)}. ${d.assignedReason}` });
    for (const h of d.history.slice(1)) {
      if (h.stage === "won") fact(c, { at: h.at, actorId: d.ownerId, kind: "deal.won", entity: "deal", entityId: d.id, dealId: d.id, summary: `Won ${d.title} with ${acct.name}` });
      else if (h.stage === "lost") fact(c, { at: h.at, actorId: d.ownerId, kind: "deal.lost", entity: "deal", entityId: d.id, dealId: d.id, summary: `Lost ${d.title} (${d.lostReason})` });
      else fact(c, { at: h.at, actorId: d.ownerId, kind: "deal.stage", entity: "deal", entityId: d.id, dealId: d.id, summary: `Moved ${d.title} to ${bp.stages[h.stage]}` });
    }
  }
  for (const q of quotes) {
    if (q.approval) fact(c, { at: q.approval.requestedAt, actorId: q.approval.requestedBy, kind: "quote.approval_requested", entity: "quote", entityId: q.id, dealId: q.dealId, summary: `Requested approval for ${q.approval.discountPct}% discount on ${q.number ?? `draft v${q.version}`}` });
    if (q.approval?.status === "approved") fact(c, { at: q.approval.decidedAt!, actorId: q.approval.approverId!, kind: "quote.approved", entity: "quote", entityId: q.id, dealId: q.dealId, summary: `Approved ${q.approval.discountPct}% discount` });
    if (q.issuedAt) fact(c, { at: q.issuedAt, actorId: q.createdBy, kind: "quote.issued", entity: "quote", entityId: q.id, dealId: q.dealId, summary: `Issued ${q.number} (v${q.version})` });
    else fact(c, { at: q.createdAt, actorId: q.createdBy, kind: "quote.created", entity: "quote", entityId: q.id, dealId: q.dealId, summary: `Created draft ${v.quote.toLowerCase()} v${q.version}` });
  }
  for (const a of activities.filter((x) => x.doneAt)) {
    fact(c, { at: a.doneAt!, actorId: a.ownerId, kind: "activity.logged", entity: "activity", entityId: a.id, dealId: a.dealId, summary: a.subject });
  }
  for (const m of commitments.filter((x) => x.closedAt)) {
    fact(c, { at: m.closedAt!, actorId: m.ownerId, kind: m.status === "kept" ? "promise.kept" : "promise.broken", entity: "promise", entityId: m.id, dealId: m.dealId, summary: `${m.status === "kept" ? "Kept" : "Broken"}: ${m.text}` });
  }
  fact(c, { at: now - 2 * MIN, actorId: "system", kind: "workspace.created", entity: "workspace", entityId: industry, dealId: null, summary: `Demo workspace for ${bp.company.short} (${bp.name}) is ready` });
  c.facts.sort((a, b) => a.at - b.at);

  // account owners follow their most recent deal
  for (const a of accounts) {
    const latest = deals.filter((d) => d.accountId === a.id).sort((x, y) => y.createdAt - x.createdAt)[0];
    if (latest) {
      a.ownerId = latest.ownerId;
      a.createdAt = Math.min(a.createdAt, latest.createdAt - DAY);
    }
  }

  return {
    version: 2,
    workspace: {
      industry,
      company: bp.company.name,
      city: bp.company.city,
      state: bp.company.state,
      anchorAt: now,
      seq: { deal: 1000 + deals.length, quote: fyCount.get(curFy) ?? 23, quoteFy: curFy, id: 1 },
    },
    users: TEAM.map((u) => ({ ...u })),
    accounts,
    contacts,
    products,
    deals,
    activities,
    commitments,
    quotes,
    facts: c.facts,
    // operations history is generated on top of this by domain/erp/seed.ts (see domain/platform.ts)
    erp: null,
  };
}

/** Months covered by the won-revenue trend */
export const TREND_MONTHS = 6;
export const monthStart = startOfMonth;

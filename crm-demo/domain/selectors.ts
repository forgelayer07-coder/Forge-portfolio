/**
 * Read models: every number the UI shows is computed here from the records, with the rule written next to it.
 * (Reports promise "every number can be explained", so each metric has a definition string.)
 */
import type { Blueprint } from "./blueprints";
import { DAY, addMonths, daysBetween, endOfDay, fmtMonth, startOfDay, startOfMonth, startOfQuarter } from "./dates";
import { DISCOUNT_LIMIT, can } from "./policy";
import { fingerprint } from "./quote";
import { OPEN_STAGES, PROBABILITY, STAGE_ORDER, STALL_DAYS, isOpen } from "./stages";
import type { Account, Activity, Commitment, Contact, CrmData, Deal, Fact, Id, Millis, Product, Quote, StageId, User } from "./types";

// ---------------------------------------------------------------- lookups (cached per array instance)

const cache = new WeakMap<object, Map<Id, unknown>>();
function indexOf<T extends { id: Id }>(xs: T[]): Map<Id, T> {
  let m = cache.get(xs) as Map<Id, T> | undefined;
  if (!m) {
    m = new Map(xs.map((x) => [x.id, x]));
    cache.set(xs, m);
  }
  return m;
}
export const userOf = (d: CrmData, id: Id): User | undefined => indexOf(d.users).get(id);
export const accountOf = (d: CrmData, id: Id): Account | undefined => indexOf(d.accounts).get(id);
export const contactOf = (d: CrmData, id: Id): Contact | undefined => indexOf(d.contacts).get(id);
export const productOf = (d: CrmData, id: Id): Product | undefined => indexOf(d.products).get(id);
export const dealOf = (d: CrmData, id: Id): Deal | undefined => indexOf(d.deals).get(id);
export const quoteOf = (d: CrmData, id: Id): Quote | undefined => indexOf(d.quotes).get(id);

export const weighted = (deal: Deal) => Math.round((deal.value * PROBABILITY[deal.stage]) / 100);
export const sellers = (d: CrmData) => d.users.filter((u) => u.role !== "ops");

export type Scope = "mine" | "team";
export const inScope = (deal: Deal, scope: Scope, actorId: Id) => scope === "team" || deal.ownerId === actorId;

// ---------------------------------------------------------------- dashboard

export const METRIC_RULES = {
  openPipeline: "Sum of expected value (before GST) of every open deal, from New to the last open stage.",
  weighted: "Each open deal's value × its stage probability (New 5%, Contacted 10%, Qualified 25%, Analysis 40%, Proposal 60%, Negotiation 80%).",
  wonMonth: "Value of deals marked won since the 1st of this month, compared with the same days last month.",
  winRate: "Won ÷ (won + lost) for deals closed in the last 90 days.",
  cycle: "Average days from enquiry to won, for deals won in the last 180 days.",
  conversion: "Share of enquiries created in the last 180 days that reached each stage (from stage history).",
  onTime: "Follow-ups completed on or before their due day, out of all follow-ups due in the last 30 days.",
  stalled: "Open deals with no activity for longer than the stage allows (New 1 day, Contacted 4, Qualified/Analysis 10, Proposal 7, Negotiation 6), or past their close date.",
} as const;

export interface Kpis {
  openValue: number;
  openCount: number;
  weightedValue: number;
  wonMonth: number;
  wonMonthCount: number;
  wonPrevSamePeriod: number;
  winRate: number;
  winRatePrev: number;
  cycleDays: number;
  avgWon: number;
}

export function kpis(d: CrmData, now: Millis, ownerId?: Id): Kpis {
  const deals = ownerId ? d.deals.filter((x) => x.ownerId === ownerId) : d.deals;
  const open = deals.filter((x) => isOpen(x.stage));
  const m0 = startOfMonth(now);
  const prevStart = addMonths(now, -1);
  const prevSame = prevStart + (now - m0);
  const won = deals.filter((x) => x.stage === "won" && x.closedAt);
  const wonM = won.filter((x) => x.closedAt! >= m0);
  const wonP = won.filter((x) => x.closedAt! >= prevStart && x.closedAt! <= prevSame);
  const closedIn = (from: Millis, to: Millis) => deals.filter((x) => x.closedAt && x.closedAt >= from && x.closedAt < to);
  const rate = (xs: Deal[]) => {
    const w = xs.filter((x) => x.stage === "won").length;
    return xs.length ? (w / xs.length) * 100 : 0;
  };
  const won180 = won.filter((x) => x.closedAt! >= now - 180 * DAY);
  return {
    openValue: open.reduce((s, x) => s + x.value, 0),
    openCount: open.length,
    weightedValue: open.reduce((s, x) => s + weighted(x), 0),
    wonMonth: wonM.reduce((s, x) => s + x.value, 0),
    wonMonthCount: wonM.length,
    wonPrevSamePeriod: wonP.reduce((s, x) => s + x.value, 0),
    winRate: rate(closedIn(now - 90 * DAY, now + 1)),
    winRatePrev: rate(closedIn(now - 180 * DAY, now - 90 * DAY)),
    cycleDays: won180.length ? Math.round(won180.reduce((s, x) => s + (x.closedAt! - x.createdAt) / DAY, 0) / won180.length) : 0,
    avgWon: won180.length ? Math.round(won180.reduce((s, x) => s + x.value, 0) / won180.length) : 0,
  };
}

export interface MonthPoint {
  start: Millis;
  label: string;
  value: number;
  count: number;
}

/** Won value per calendar month, oldest first (current month last, partial). */
export function monthlyWon(d: CrmData, now: Millis, months = 6, ownerId?: Id): MonthPoint[] {
  const out: MonthPoint[] = [];
  for (let k = months - 1; k >= 0; k--) {
    const start = addMonths(now, -k);
    const end = addMonths(start, 1);
    const xs = d.deals.filter((x) => x.stage === "won" && x.closedAt && x.closedAt >= start && x.closedAt < end && (!ownerId || x.ownerId === ownerId));
    out.push({ start, label: fmtMonth(start), value: xs.reduce((s, x) => s + x.value, 0), count: xs.length });
  }
  return out;
}

/** Monthly target: the average of complete months × 1.15, rounded to ₹1 lakh. Displayed as a reference line. */
export function monthlyTarget(points: MonthPoint[]) {
  const done = points.slice(0, -1).filter((p) => p.value > 0);
  if (!done.length) return 0;
  const avg = done.reduce((s, p) => s + p.value, 0) / done.length;
  return Math.max(10_000_000, Math.round((avg * 1.15) / 10_000_000) * 10_000_000);
}

/** Weekly count of new enquiries, last n weeks (for sparklines). */
export function weeklyNew(d: CrmData, now: Millis, weeks = 8): number[] {
  const end = endOfDay(now);
  return Array.from({ length: weeks }, (_, k) => {
    const to = end - (weeks - 1 - k) * 7 * DAY;
    const from = to - 7 * DAY;
    return d.deals.filter((x) => x.createdAt > from && x.createdAt <= to).length;
  });
}

/** Weekly won value, last n weeks (for sparklines). */
export function weeklyWon(d: CrmData, now: Millis, weeks = 8): number[] {
  const end = endOfDay(now);
  return Array.from({ length: weeks }, (_, k) => {
    const to = end - (weeks - 1 - k) * 7 * DAY;
    const from = to - 7 * DAY;
    return d.deals.filter((x) => x.stage === "won" && x.closedAt && x.closedAt > from && x.closedAt <= to).reduce((s, x) => s + x.value, 0);
  });
}

export interface StageBucket {
  stage: StageId;
  count: number;
  value: number;
  weighted: number;
}

export function pipelineByStage(d: CrmData, stages: StageId[] = OPEN_STAGES, filter?: (x: Deal) => boolean): StageBucket[] {
  return stages.map((stage) => {
    const xs = d.deals.filter((x) => x.stage === stage && (!filter || filter(x)));
    return { stage, count: xs.length, value: xs.reduce((s, x) => s + x.value, 0), weighted: xs.reduce((s, x) => s + weighted(x), 0) };
  });
}

// ---------------------------------------------------------------- risk

export interface Stall {
  deal: Deal;
  quietDays: number;
  reasons: string[];
  severity: number;
}

export function stalledDeals(d: CrmData, now: Millis, filter?: (x: Deal) => boolean): Stall[] {
  const out: Stall[] = [];
  for (const deal of d.deals) {
    if (!isOpen(deal.stage) || (filter && !filter(deal))) continue;
    const quietDays = daysBetween(deal.lastActivityAt, now);
    const reasons: string[] = [];
    let severity = 0;
    if (quietDays > STALL_DAYS[deal.stage]) {
      reasons.push(`No activity for ${quietDays} days`);
      severity += quietDays / STALL_DAYS[deal.stage];
    }
    const overClose = daysBetween(deal.expectedCloseAt, now);
    if (overClose > 0) {
      reasons.push(`Close date passed ${overClose} day${overClose > 1 ? "s" : ""} ago`);
      severity += 1 + overClose / 7;
    }
    if (!reasons.length) continue;
    const planned = d.activities.some((a) => a.dealId === deal.id && !a.doneAt);
    if (!planned) {
      reasons.push("No next step planned");
      severity += 0.5;
    }
    out.push({ deal, quietDays, reasons, severity });
  }
  return out.sort((a, b) => b.severity - a.severity);
}

// ---------------------------------------------------------------- today

export interface TodayItem {
  kind: "activity" | "promise";
  id: Id;
  at: Millis;
  overdue: boolean;
  activity?: Activity;
  promise?: Commitment;
  deal?: Deal;
}

export interface Today {
  overdue: TodayItem[];
  today: TodayItem[];
  upcoming: TodayItem[];
  promisesOurs: Commitment[];
  promisesTheirs: Commitment[];
  approvals: Quote[];
  myRequests: Quote[];
  doneToday: number;
}

export function todayFor(d: CrmData, actor: User, now: Millis): Today {
  const sod = startOfDay(now);
  const eod = endOfDay(now);
  const week = eod + 7 * DAY;
  const deals = indexOf(d.deals);
  const items: TodayItem[] = d.activities
    .filter((a) => a.ownerId === actor.id && !a.doneAt && a.dueAt !== null && a.dueAt <= week)
    .map((a) => ({ kind: "activity" as const, id: a.id, at: a.dueAt!, overdue: a.dueAt! < sod, activity: a, deal: a.dealId ? deals.get(a.dealId) : undefined }))
    .sort((a, b) => a.at - b.at);
  const myPromises = d.commitments.filter((m) => m.status === "open" && m.ownerId === actor.id && m.dueAt <= week).sort((a, b) => a.dueAt - b.dueAt);
  return {
    overdue: items.filter((x) => x.at < sod),
    today: items.filter((x) => x.at >= sod && x.at <= eod),
    upcoming: items.filter((x) => x.at > eod),
    promisesOurs: myPromises.filter((m) => m.direction === "ours"),
    promisesTheirs: myPromises.filter((m) => m.direction === "theirs"),
    approvals: approvalsFor(d, actor),
    myRequests: d.quotes.filter((q) => q.approval && q.approval.requestedBy === actor.id && q.status === "draft"),
    doneToday: d.activities.filter((a) => a.ownerId === actor.id && a.doneAt && a.doneAt >= sod).length,
  };
}

/** Requests this person may decide: pending, still matching the content, not their own, within their limit. */
export function approvalsFor(d: CrmData, actor: User): Quote[] {
  return d.quotes
    .filter((q) => q.status === "draft" && q.approval?.status === "pending")
    .filter((q) => q.approval!.requestedBy !== actor.id && can.approve(actor, q.approval!.discountPct) && q.approval!.hash === fingerprint(q))
    .sort((a, b) => a.approval!.requestedAt - b.approval!.requestedAt);
}

export const pendingApprovals = (d: CrmData) => d.quotes.filter((q) => q.status === "draft" && q.approval?.status === "pending");

// ---------------------------------------------------------------- thread

export const quotesOf = (d: CrmData, dealId: Id) => d.quotes.filter((q) => q.dealId === dealId).sort((a, b) => b.version - a.version);
export const activitiesOf = (d: CrmData, dealId: Id) => d.activities.filter((a) => a.dealId === dealId);
export const promisesOf = (d: CrmData, dealId: Id) => d.commitments.filter((m) => m.dealId === dealId).sort((a, b) => a.dueAt - b.dueAt);
export const nextStepOf = (d: CrmData, dealId: Id) =>
  d.activities.filter((a) => a.dealId === dealId && !a.doneAt && a.dueAt).sort((a, b) => a.dueAt! - b.dueAt!)[0];

/** The thread's story = its ledger facts, newest first. */
export const factsOf = (d: CrmData, dealId: Id): Fact[] => d.facts.filter((f) => f.dealId === dealId).sort((a, b) => b.at - a.at);

export function accountStats(d: CrmData, accountId: Id) {
  const deals = d.deals.filter((x) => x.accountId === accountId);
  const won = deals.filter((x) => x.stage === "won");
  const lost = deals.filter((x) => x.stage === "lost");
  const open = deals.filter((x) => isOpen(x.stage));
  const last = Math.max(0, ...deals.map((x) => x.lastActivityAt));
  return {
    deals,
    open,
    wonValue: won.reduce((s, x) => s + x.value, 0),
    openValue: open.reduce((s, x) => s + x.value, 0),
    winRate: won.length + lost.length ? (won.length / (won.length + lost.length)) * 100 : null,
    lastActivityAt: last || null,
  };
}

/** Relationship health for the customers list: active, cooling or at risk. */
export function accountHealth(d: CrmData, accountId: Id, now: Millis): { label: string; tone: "ok" | "warn" | "danger" | "neutral" } {
  const s = accountStats(d, accountId);
  if (!s.deals.length) return { label: "New", tone: "neutral" };
  const quiet = s.lastActivityAt ? daysBetween(s.lastActivityAt, now) : 999;
  if (s.open.length && quiet <= 10) return { label: "Active", tone: "ok" };
  if (quiet <= 45) return { label: "Cooling", tone: "warn" };
  return { label: "Dormant", tone: "danger" };
}

// ---------------------------------------------------------------- reports

export function funnel(d: CrmData, now: Millis, days = 180) {
  const from = now - days * DAY;
  const cohort = d.deals.filter((x) => x.createdAt >= from);
  const reached = (s: StageId) => cohort.filter((x) => x.history.some((h) => h.stage === s) || (s !== "lost" && STAGE_ORDER.indexOf(x.stage) >= STAGE_ORDER.indexOf(s) && x.stage !== "lost")).length;
  const stages: StageId[] = ["new", "contacted", "qualified", "analysis", "proposal", "negotiation", "won"];
  const total = cohort.length || 1;
  return stages.map((s) => {
    const n = s === "new" ? cohort.length : reached(s);
    return { stage: s, count: n, pct: (n / total) * 100 };
  });
}

export function lostReasons(d: CrmData) {
  const m = new Map<string, { count: number; value: number }>();
  for (const x of d.deals) {
    if (x.stage !== "lost" || !x.lostReason) continue;
    const r = m.get(x.lostReason) ?? { count: 0, value: 0 };
    r.count++;
    r.value += x.value;
    m.set(x.lostReason, r);
  }
  return [...m.entries()].map(([reason, v]) => ({ reason, ...v })).sort((a, b) => b.count - a.count || b.value - a.value);
}

export function bySource(d: CrmData) {
  const m = new Map<string, { enquiries: number; won: number; wonValue: number; open: number }>();
  for (const x of d.deals) {
    const r = m.get(x.source) ?? { enquiries: 0, won: 0, wonValue: 0, open: 0 };
    r.enquiries++;
    if (x.stage === "won") {
      r.won++;
      r.wonValue += x.value;
    }
    if (isOpen(x.stage)) r.open++;
    m.set(x.source, r);
  }
  return [...m.entries()].map(([source, v]) => ({ source, ...v, rate: v.enquiries ? (v.won / v.enquiries) * 100 : 0 })).sort((a, b) => b.enquiries - a.enquiries);
}

export function leaderboard(d: CrmData, now: Millis) {
  const q0 = startOfQuarter(now);
  const m30 = now - 30 * DAY;
  return sellers(d)
    .map((u) => {
      const mine = d.deals.filter((x) => x.ownerId === u.id);
      const wonQ = mine.filter((x) => x.stage === "won" && x.closedAt && x.closedAt >= q0);
      const closed = mine.filter((x) => x.closedAt && x.closedAt >= now - 90 * DAY);
      const acts = d.activities.filter((a) => a.ownerId === u.id);
      const due30 = acts.filter((a) => a.dueAt && a.dueAt >= m30 && a.dueAt <= now);
      const onTime = due30.filter((a) => a.doneAt && a.doneAt <= endOfDay(a.dueAt!)).length;
      return {
        user: u,
        wonValue: wonQ.reduce((s, x) => s + x.value, 0),
        wonCount: wonQ.length,
        openValue: mine.filter((x) => isOpen(x.stage)).reduce((s, x) => s + x.value, 0),
        openCount: mine.filter((x) => isOpen(x.stage)).length,
        winRate: closed.length ? (closed.filter((x) => x.stage === "won").length / closed.length) * 100 : null,
        activities30: acts.filter((a) => a.doneAt && a.doneAt >= m30).length,
        onTimePct: due30.length ? (onTime / due30.length) * 100 : null,
        overdue: acts.filter((a) => !a.doneAt && a.dueAt && a.dueAt < startOfDay(now)).length,
      };
    })
    .filter((r) => r.openCount || r.wonCount || r.activities30)
    .sort((a, b) => b.wonValue - a.wonValue || b.openValue - a.openValue);
}

/** Average days spent in each stage, from history, for deals that left the stage. */
export function stageAging(d: CrmData) {
  return OPEN_STAGES.map((s) => {
    const spans: number[] = [];
    for (const x of d.deals) {
      const i = x.history.findIndex((h) => h.stage === s);
      if (i >= 0 && i < x.history.length - 1) spans.push((x.history[i + 1].at - x.history[i].at) / DAY);
    }
    return { stage: s, days: spans.length ? spans.reduce((a, b) => a + b, 0) / spans.length : 0, samples: spans.length };
  });
}

// ---------------------------------------------------------------- duplicates

const STOP = new Set(["pvt", "ltd", "private", "limited", "llp", "co", "company", "the", "and", "&", "inc", "india", "industries", "family", "works"]);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9& ]+/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));

function lev(a: string, b: string) {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Possible duplicates for a typed name / email. Never merges by itself: the user decides. */
const GENERIC_MAIL = new Set(["mail.example", "gmail.com", "yahoo.com", "yahoo.co.in", "outlook.com", "hotmail.com", "rediffmail.com", "icloud.com"]);

export function similarAccounts(d: CrmData, name: string, email = ""): { account: Account; why: string }[] {
  const t = norm(name);
  const raw = email.includes("@") ? email.split("@")[1].toLowerCase() : "";
  // a shared mailbox domain (gmail, mail.example...) says nothing about which company it is
  const domain = GENERIC_MAIL.has(raw) ? "" : raw;
  const out: { account: Account; why: string; score: number }[] = [];
  if (t.join("").length < 3 && !domain) return [];
  for (const a of d.accounts) {
    const at = norm(a.name);
    const inter = t.filter((w) => at.some((x) => x === w || (w.length > 3 && lev(w, x) <= 1))).length;
    const jac = inter / Math.max(1, new Set([...t, ...at]).size);
    const joinedA = at.join(" ");
    const joinedT = t.join(" ");
    let score = jac;
    let why = jac >= 0.5 ? "Similar name" : "";
    if (joinedT.length >= 4 && (joinedA.startsWith(joinedT) || joinedT.startsWith(joinedA))) {
      score = Math.max(score, 0.8);
      why = "Name starts the same";
    }
    if (domain && d.contacts.some((c) => c.accountId === a.id && c.email.toLowerCase().endsWith("@" + domain))) {
      score = 1;
      why = "Same email domain";
    }
    if (score >= 0.5) out.push({ account: a, why, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 3).map(({ account, why }) => ({ account, why }));
}

// ---------------------------------------------------------------- alerts (bell)

export interface Alert {
  id: string;
  tone: "violet" | "warn" | "danger" | "info" | "ok";
  title: string;
  detail: string;
  at: Millis;
  dealId?: Id;
  quoteId?: Id;
  href?: string;
}

export function alertsFor(d: CrmData, actor: User, now: Millis, bp: Blueprint): Alert[] {
  const out: Alert[] = [];
  for (const q of approvalsFor(d, actor)) {
    const who = userOf(d, q.approval!.requestedBy);
    out.push({ id: `ap-${q.id}`, tone: "violet", title: `${who?.first} needs approval`, detail: `${q.approval!.discountPct}% discount on ${accountOf(d, q.accountId)?.name}`, at: q.approval!.requestedAt, quoteId: q.id, href: "/approvals/" });
  }
  for (const q of d.quotes) {
    const a = q.approval;
    if (!a || a.requestedBy !== actor.id || a.status === "pending" || !a.decidedAt || now - a.decidedAt > 3 * DAY) continue;
    const who = a.approverId ? userOf(d, a.approverId) : undefined;
    out.push({ id: `dc-${q.id}`, tone: a.status === "approved" ? "ok" : "danger", title: `${who?.first ?? "A manager"} ${a.status === "approved" ? "approved" : "declined"} your request`, detail: `${a.discountPct}% on ${accountOf(d, q.accountId)?.name}`, at: a.decidedAt, quoteId: q.id });
  }
  const sod = startOfDay(now);
  const overdue = d.activities.filter((a) => a.ownerId === actor.id && !a.doneAt && a.dueAt && a.dueAt < sod);
  if (overdue.length) out.push({ id: "overdue", tone: "danger", title: `${overdue.length} overdue follow-up${overdue.length > 1 ? "s" : ""}`, detail: "Oldest first on Today", at: Math.min(...overdue.map((a) => a.dueAt!)), href: "/today/" });
  for (const m of d.commitments) {
    if (m.status !== "open" || m.ownerId !== actor.id || m.direction !== "theirs" || m.dueAt > endOfDay(now)) continue;
    out.push({ id: `pr-${m.id}`, tone: "info", title: `${accountOf(d, m.accountId)?.name} promised`, detail: `${m.text} (${m.dueAt < sod ? "overdue" : "due today"})`, at: m.dueAt, dealId: m.dealId });
  }
  if (actor.role === "manager" || actor.role === "owner") {
    const st = stalledDeals(d, now).slice(0, 3);
    for (const s of st) out.push({ id: `st-${s.deal.id}`, tone: "warn", title: `${bp.vocab.deal} at risk`, detail: `${s.deal.title}: ${s.reasons[0].toLowerCase()}`, at: s.deal.lastActivityAt, dealId: s.deal.id });
  }
  return out.sort((a, b) => b.at - a.at);
}

export const discountLimitOf = (u: User) => DISCOUNT_LIMIT[u.role];

/** True once the visitor has recorded anything: every seeded fact is older than the workspace anchor. */
export function hasVisitorChanges(d: CrmData): boolean {
  return d.facts.some((f) => f.at > d.workspace.anchorAt);
}

/**
 * Commands: the only way state changes. Each one validates (rules + permissions), applies the change and appends
 * ledger facts in the same step, then returns either Done (what to tell the user) or a Problem (why not, and the fix).
 * Pure: (data, ctx, input) → outcome. The store adds persistence and undo; a server would add transactions.
 *
 * Automations live here too, and are recorded as facts by "automation" so every automatic change is explained.
 */
import { produce, type Draft } from "immer";
import { article, lc, type Blueprint } from "./blueprints";
import { DAY, HOUR, fmtDate, fyLabel, relDay, fmtTime } from "./dates";
import { inr, pct } from "./money";
import { DISCOUNT_LIMIT, ROLE_LABEL, can, editDealProblem, isSeller, permProblem, type Problem, type UiIntent } from "./policy";
import { approvalNeed, fingerprint, quoteNumber, quoteTotals } from "./quote";
import { CONTACT_TYPES, checkMove, isClosed, isOpen, liveQuote, rank } from "./stages";
import type {
  Account, Activity, ActivityType, Commitment, CrmData, Deal, Fact, Id, Millis, Paise, PromiseDirection, Quote, QuoteLine, StageId, User,
} from "./types";

export interface Ctx {
  actor: User;
  now: Millis;
  bp: Blueprint;
}

export interface Done {
  message: string;
  detail?: string;
  /** Offer "Undo" on the toast */
  undoable?: boolean;
  /** Play the won celebration */
  celebrate?: boolean;
  /** Id of the record created or changed */
  id?: Id;
  /** Saved, but something still blocks the next step: show this rule notice too */
  notice?: Problem;
  /** Don't toast (autosave) */
  silent?: boolean;
  /** A follow-on to offer on the toast, e.g. "Open SO-2041" after a deal is won */
  link?: { label: string; intent: UiIntent };
}

export type Outcome = { ok: true; data: CrmData; done: Done } | { ok: false; problem: Problem };

export type D = Draft<CrmData>;
export type Recipe<I> = (d: D, ctx: Ctx, input: I) => Done | Problem;

export const isProblem = (x: unknown): x is Problem => !!x && typeof x === "object" && "code" in x;

/**
 * A reaction runs when a matching fact is recorded, inside the same unit of work (in-process domain events): another
 * module can follow up (a won deal opens a sales order) or veto (an order in production blocks reopening its deal).
 * A veto returns a Problem and the whole command is rolled back, so modules never end up half-changed.
 */
export type Reaction = (d: D, ctx: Ctx, fact: Fact) => { note?: string; link?: Done["link"] } | Problem | void;

/** Upper bound on facts processed by reactions in one command (guards against a reaction loop) */
const REACTION_BUDGET = 400;

export function execute<I>(data: CrmData, ctx: Ctx, recipe: Recipe<I>, input: I, reactions: readonly Reaction[] = []): Outcome {
  let result: Done | Problem = { message: "" };
  const next = produce(data, (d) => {
    const from = d.facts.length;
    result = recipe(d, ctx, input);
    if (isProblem(result) || !reactions.length) return;
    const notes: string[] = [];
    let link = result.link;
    for (let i = from; i < d.facts.length && i < from + REACTION_BUDGET; i++) {
      for (const react of reactions) {
        const r = react(d, ctx, d.facts[i] as Fact);
        if (!r) continue;
        if (isProblem(r)) {
          result = r;
          return;
        }
        if (r.note) notes.push(r.note);
        link ??= r.link;
      }
    }
    if (notes.length || link) result = { ...result, detail: [result.detail, ...notes].filter(Boolean).join(" "), link };
  });
  return isProblem(result) ? { ok: false, problem: result } : { ok: true, data: next, done: result };
}

// ---------------------------------------------------------------- helpers (shared with the operations module)

export const newId = (d: D, p: string) => `n${p}${d.workspace.seq.id++}`;

export function emit(d: D, ctx: Ctx, f: Omit<Fact, "id" | "at" | "actorId"> & { actorId?: Fact["actorId"] }) {
  d.facts.push({ id: newId(d, "f"), at: ctx.now, actorId: f.actorId ?? ctx.actor.id, ...f });
}

export const missing = (what: string): Problem => ({
  code: "not_found",
  kind: "rule",
  title: `${what} not found`,
  message: "It may have been removed, or the demo was reset.",
  remedy: "Refresh the page and try again.",
});

export const invalid = (title: string, message: string, remedy = "Check the highlighted field."): Problem => ({
  code: "validation",
  kind: "rule",
  title,
  message,
  remedy,
});

function getDeal(d: D, id: Id) {
  return d.deals.find((x) => x.id === id);
}

function enterStage(d: D, ctx: Ctx, deal: Draft<Deal>, to: StageId, by: Id | "automation") {
  deal.stage = to;
  deal.stageEnteredAt = ctx.now;
  deal.history.push({ stage: to, at: ctx.now, by });
  deal.rev++;
}

/** Cancel planned follow-ups when a deal closes (recorded, never silent). */
function cancelPlanned(d: D, ctx: Ctx, deal: Draft<Deal>) {
  const planned = d.activities.filter((a) => a.dealId === deal.id && !a.doneAt);
  if (!planned.length) return 0;
  d.activities = d.activities.filter((a) => !(a.dealId === deal.id && !a.doneAt));
  emit(d, ctx, {
    actorId: "automation",
    kind: "activity.rescheduled",
    entity: "deal",
    entityId: deal.id,
    dealId: deal.id,
    summary: `Cancelled ${planned.length} planned follow-up${planned.length > 1 ? "s" : ""} because the ${lc(ctx.bp.vocab.deal)} closed`,
  });
  return planned.length;
}

/** Automation: the first logged contact moves a New enquiry to Contacted. */
function autoContacted(d: D, ctx: Ctx, deal: Draft<Deal>, type: ActivityType): string | undefined {
  if (deal.stage !== "new" || !CONTACT_TYPES.has(type)) return undefined;
  enterStage(d, ctx, deal, "contacted", "automation");
  emit(d, ctx, {
    actorId: "automation",
    kind: "deal.stage",
    entity: "deal",
    entityId: deal.id,
    dealId: deal.id,
    summary: `Moved to ${ctx.bp.stages.contacted} automatically: first contact logged`,
  });
  return `Moved to ${ctx.bp.stages.contacted} automatically (first contact logged).`;
}

const ACTIVITY_NOUN: Record<ActivityType, string> = {
  call: "Call", meeting: "Meeting", visit: "Visit", email: "Email", whatsapp: "WhatsApp message", note: "Note", task: "Task",
};

// ---------------------------------------------------------------- enquiries

export interface NewEnquiry {
  accountId: Id | null;
  accountName: string;
  kind: "company" | "person";
  segment: string;
  city: string;
  state: string;
  contactName: string;
  contactTitle: string;
  phone: string;
  email: string;
  title: string;
  requirement: string;
  source: string;
  estimate: Paise;
  /** "auto" runs the assignment rule */
  ownerId: Id | "auto";
}

/**
 * The assignment rule, shared by createEnquiry and the form preview:
 * manual choice > existing relationship (the account's owner) > the sales executive with the fewest open threads.
 */
export function assignOwner(d: CrmData, actor: User, account: Account | undefined, manual: Id | "auto", dealsWord: string): { ownerId: Id; reason: string } {
  if (manual !== "auto") {
    const o = d.users.find((u) => u.id === manual);
    return { ownerId: manual, reason: manual === actor.id ? `Manual: ${actor.first} took it` : `Manual: assigned to ${o?.first} by ${actor.first}` };
  }
  if (account && d.users.some((u) => u.id === account.ownerId && isSeller(u))) {
    return { ownerId: account.ownerId, reason: `Existing relationship: ${d.users.find((u) => u.id === account.ownerId)?.first} manages ${account.name}` };
  }
  const execs = d.users.filter((u) => u.role === "exec");
  const load = (uid: Id) => d.deals.filter((x) => x.ownerId === uid && isOpen(x.stage)).length;
  const best = [...execs].sort((a, b) => load(a.id) - load(b.id) || a.id.localeCompare(b.id))[0];
  return { ownerId: best.id, reason: `Workload: ${best.first} had the fewest open ${lc(dealsWord)} (${load(best.id)})` };
}

export const createEnquiry: Recipe<NewEnquiry> = (d, ctx, i) => {
  const v = ctx.bp.vocab;
  if (!i.title.trim()) return invalid(`Add a short title`, `Say what the ${lc(v.enquiry)} is about, e.g. “${ctx.bp.deals[0].title}”.`);
  if (!i.accountId && !i.accountName.trim()) return invalid(`Add the ${lc(v.account)}`, `Every ${lc(v.enquiry)} belongs to ${article(v.account)} ${lc(v.account)}.`);
  if (!i.contactName.trim()) return invalid("Add a contact person", "Name the person who enquired, so follow-ups go to someone.");
  if (!isSeller(ctx.actor)) {
    return permProblem(d as CrmData, "perm.ops_create", `${ROLE_LABEL[ctx.actor.role]} can't create ${lc(v.enquiries)}`, `${v.enquiries} are created by the sales team.`, ["exec", "manager"], ctx.actor.id);
  }

  let account = i.accountId ? d.accounts.find((a) => a.id === i.accountId) : undefined;
  if (i.accountId && !account) return missing(v.account);
  const isNewAccount = !account;
  if (!account) {
    const created = {
      id: newId(d, "a"), name: i.accountName.trim(), segment: i.segment.trim() || "Other", city: i.city.trim() || ctx.bp.company.city,
      state: i.state.trim() || ctx.bp.company.state, kind: i.kind, ownerId: ctx.actor.id, createdAt: ctx.now,
    };
    d.accounts.push(created);
    account = d.accounts[d.accounts.length - 1];
  }
  let contact = d.contacts.find((c) => c.accountId === account!.id && c.name.toLowerCase() === i.contactName.trim().toLowerCase());
  if (!contact) {
    d.contacts.push({
      id: newId(d, "c"), accountId: account.id, name: i.contactName.trim(), title: i.contactTitle.trim() || (i.kind === "person" ? ctx.bp.personTitle : "Contact"),
      phone: i.phone.trim(), email: i.email.trim(), primary: !d.contacts.some((c) => c.accountId === account!.id),
    });
    contact = d.contacts[d.contacts.length - 1];
  }

  const { ownerId, reason } = assignOwner(d as CrmData, ctx.actor, isNewAccount ? undefined : account, i.ownerId, v.deals);

  const ref = ++d.workspace.seq.deal;
  const deal: Deal = {
    id: newId(d, "d"), ref, title: i.title.trim(), accountId: account.id, contactId: contact.id, ownerId, stage: "new",
    value: Math.max(0, Math.round(i.estimate)), source: i.source || ctx.bp.sources[0], requirement: i.requirement.trim(),
    qualification: { need: i.requirement.trim() ? i.title.trim() : "", budget: i.estimate > 0 ? i.estimate : null, timeline: "", decisionMaker: "" },
    assignedReason: reason, createdAt: ctx.now, stageEnteredAt: ctx.now, lastActivityAt: ctx.now,
    expectedCloseAt: ctx.now + 45 * DAY, closedAt: null, lostReason: null,
    history: [{ stage: "new", at: ctx.now, by: ctx.actor.id }], rev: 1,
  };
  d.deals.push(deal);
  emit(d, ctx, { kind: "deal.created", entity: "deal", entityId: deal.id, dealId: deal.id, summary: `${v.enquiry} from ${account.name} via ${deal.source}: ${deal.title}` });
  const owner = d.users.find((u) => u.id === ownerId)!;
  emit(d, ctx, { actorId: "automation", kind: "deal.assigned", entity: "deal", entityId: deal.id, dealId: deal.id, summary: `Assigned to ${owner.first}. ${reason}` });

  // automation: first-response follow-up within 2 hours
  d.activities.push({
    id: newId(d, "t"), dealId: deal.id, accountId: account.id, type: "call", subject: "Call within 2 hours (first response)", notes: "",
    ownerId, createdAt: ctx.now, dueAt: ctx.now + 2 * HOUR, doneAt: null,
  });
  emit(d, ctx, { actorId: "automation", kind: "activity.planned", entity: "deal", entityId: deal.id, dealId: deal.id, summary: `Planned a first-response call for ${owner.first} by ${fmtTime(ctx.now + 2 * HOUR)}` });

  return {
    message: `${v.enquiry} #${ref} created`,
    detail: `Assigned to ${owner.first}. ${reason}. A first-response call is planned within 2 hours.`,
    id: deal.id,
    undoable: true,
  };
};

// ---------------------------------------------------------------- activities

export interface LogActivity {
  dealId: Id;
  type: ActivityType;
  subject: string;
  notes: string;
  /** true = it happened; false = plan it for dueAt */
  done: boolean;
  dueAt: Millis | null;
}

export const logActivity: Recipe<LogActivity> = (d, ctx, i) => {
  const deal = getDeal(d, i.dealId);
  if (!deal) return missing(ctx.bp.vocab.deal);
  const perm = editDealProblem(d as CrmData, ctx.actor, deal as Deal, lc(ctx.bp.vocab.deal));
  if (perm) return perm;
  if (!i.subject.trim()) return invalid("Add a subject", "A few words is enough, e.g. “Discussed delivery dates”.");
  if (!i.done && !i.dueAt) return invalid("Pick a date", "A planned follow-up needs a date and time.");

  const a: Activity = {
    id: newId(d, "t"), dealId: deal.id, accountId: deal.accountId, type: i.type, subject: i.subject.trim(), notes: i.notes.trim(),
    ownerId: ctx.actor.role === "exec" ? ctx.actor.id : deal.ownerId, createdAt: ctx.now, dueAt: i.done ? null : i.dueAt, doneAt: i.done ? ctx.now : null,
  };
  d.activities.push(a);
  let auto: string | undefined;
  if (i.done) {
    deal.lastActivityAt = ctx.now;
    emit(d, ctx, { kind: "activity.logged", entity: "activity", entityId: a.id, dealId: deal.id, summary: `${ACTIVITY_NOUN[a.type]}: ${a.subject}` });
    auto = autoContacted(d, ctx, deal, a.type);
  } else {
    emit(d, ctx, { kind: "activity.planned", entity: "activity", entityId: a.id, dealId: deal.id, summary: `Planned ${ACTIVITY_NOUN[a.type].toLowerCase()}: ${a.subject} (${relDay(a.dueAt!, ctx.now)})` });
  }
  return {
    message: i.done ? `${ACTIVITY_NOUN[a.type]} logged` : `${ACTIVITY_NOUN[a.type]} planned for ${relDay(a.dueAt!, ctx.now).toLowerCase()}, ${fmtTime(a.dueAt!)}`,
    detail: auto,
    id: a.id,
    undoable: true,
  };
};

export const completeActivity: Recipe<{ id: Id; outcome?: string }> = (d, ctx, i) => {
  const a = d.activities.find((x) => x.id === i.id);
  if (!a) return missing("Activity");
  const deal = a.dealId ? getDeal(d, a.dealId) : undefined;
  if (deal) {
    const perm = editDealProblem(d as CrmData, ctx.actor, deal as Deal, lc(ctx.bp.vocab.deal));
    if (perm && a.ownerId !== ctx.actor.id) return perm;
  }
  if (a.doneAt) return { message: "Already done", silent: true };
  a.doneAt = ctx.now;
  if (i.outcome?.trim()) a.notes = [a.notes, i.outcome.trim()].filter(Boolean).join("\n");
  let auto: string | undefined;
  if (deal) {
    deal.lastActivityAt = ctx.now;
    auto = autoContacted(d, ctx, deal, a.type);
  }
  emit(d, ctx, { kind: "activity.done", entity: "activity", entityId: a.id, dealId: a.dealId, summary: `Done: ${a.subject}` });
  return { message: "Marked as done", detail: auto, id: a.id, undoable: true };
};

export const rescheduleActivity: Recipe<{ id: Id; dueAt: Millis }> = (d, ctx, i) => {
  const a = d.activities.find((x) => x.id === i.id);
  if (!a) return missing("Activity");
  const deal = a.dealId ? getDeal(d, a.dealId) : undefined;
  if (deal) {
    const perm = editDealProblem(d as CrmData, ctx.actor, deal as Deal, lc(ctx.bp.vocab.deal));
    if (perm && a.ownerId !== ctx.actor.id) return perm;
  }
  a.dueAt = i.dueAt;
  emit(d, ctx, { kind: "activity.rescheduled", entity: "activity", entityId: a.id, dealId: a.dealId, summary: `Moved “${a.subject}” to ${relDay(i.dueAt, ctx.now).toLowerCase()}` });
  return { message: `Moved to ${relDay(i.dueAt, ctx.now).toLowerCase()}, ${fmtTime(i.dueAt)}`, id: a.id, undoable: true };
};

// ---------------------------------------------------------------- stages

export interface MoveStage {
  dealId: Id;
  to: StageId;
  lostReason?: string;
  note?: string;
}

export const moveStage: Recipe<MoveStage> = (d, ctx, i) => {
  const deal = getDeal(d, i.dealId);
  if (!deal) return missing(ctx.bp.vocab.deal);
  if (deal.stage === i.to) return { message: "No change", silent: true };
  const problem = checkMove(d as CrmData, ctx.bp, ctx.actor, deal as Deal, i.to);
  if (problem) return problem;
  const v = ctx.bp.vocab;
  if (i.to === "lost" && !i.lostReason?.trim()) {
    return {
      code: "rule.lost_reason",
      kind: "rule",
      title: "Pick a reason",
      message: `Every lost ${lc(v.deal)} records why, so the reports can show what to fix.`,
      remedy: "Choose the closest reason.",
      action: { label: "Choose reason", intent: { type: "lost-reason", dealId: deal.id } },
    };
  }

  const from = deal.stage;
  if (isClosed(from)) {
    // reopen
    deal.closedAt = null;
    deal.lostReason = null;
    const q = d.quotes.filter((x) => x.dealId === deal.id && (x.status === "accepted" || x.status === "declined")).sort((a, b) => b.version - a.version)[0];
    if (q) q.status = "issued";
    enterStage(d, ctx, deal, i.to, ctx.actor.id);
    emit(d, ctx, { kind: "deal.reopened", entity: "deal", entityId: deal.id, dealId: deal.id, summary: `Reopened from ${ctx.bp.stages[from]} to ${ctx.bp.stages[i.to]}` });
    return { message: `Reopened in ${ctx.bp.stages[i.to]}`, id: deal.id, undoable: true };
  }

  if (i.to === "won") {
    const q = liveQuote(d as CrmData, deal.id)!;
    const live = d.quotes.find((x) => x.id === q.id)!;
    live.status = "accepted";
    deal.value = quoteTotals(live, ctx.bp.company.state).taxable;
    deal.closedAt = ctx.now;
    enterStage(d, ctx, deal, "won", ctx.actor.id);
    cancelPlanned(d, ctx, deal);
    emit(d, ctx, { kind: "deal.won", entity: "deal", entityId: deal.id, dealId: deal.id, summary: `Won ${deal.title} at ${inr(deal.value)} (${live.number} accepted)` });
    return {
      message: `${v.deal} won`,
      detail: `${inr(deal.value)} added to this month's won revenue. ${live.number} marked accepted.`,
      celebrate: true,
      id: deal.id,
      undoable: true,
    };
  }

  if (i.to === "lost") {
    deal.closedAt = ctx.now;
    deal.lostReason = i.lostReason!.trim();
    const q = liveQuote(d as CrmData, deal.id);
    if (q) d.quotes.find((x) => x.id === q.id)!.status = "declined";
    enterStage(d, ctx, deal, "lost", ctx.actor.id);
    cancelPlanned(d, ctx, deal);
    emit(d, ctx, {
      kind: "deal.lost", entity: "deal", entityId: deal.id, dealId: deal.id,
      summary: `Lost ${deal.title}: ${deal.lostReason}${i.note?.trim() ? `. ${i.note.trim()}` : ""}`,
    });
    return { message: `Marked as ${ctx.bp.stages.lost.toLowerCase()}`, detail: `Reason recorded: ${deal.lostReason}.`, id: deal.id, undoable: true };
  }

  enterStage(d, ctx, deal, i.to, ctx.actor.id);
  const back = rank(i.to) < rank(from);
  emit(d, ctx, {
    kind: "deal.stage", entity: "deal", entityId: deal.id, dealId: deal.id,
    summary: `${back ? "Moved back" : "Moved"} from ${ctx.bp.stages[from]} to ${ctx.bp.stages[i.to]}`,
  });
  return { message: `Moved to ${ctx.bp.stages[i.to]}`, id: deal.id, undoable: true };
};

export interface Qualify {
  dealId: Id;
  need: string;
  budget: Paise | null;
  timeline: string;
  decisionMaker: string;
  /** Also move to the qualified stage when the rules allow */
  advance: boolean;
}

export const qualify: Recipe<Qualify> = (d, ctx, i) => {
  const deal = getDeal(d, i.dealId);
  if (!deal) return missing(ctx.bp.vocab.deal);
  const perm = editDealProblem(d as CrmData, ctx.actor, deal as Deal, lc(ctx.bp.vocab.deal));
  if (perm) return perm;
  deal.qualification = { need: i.need.trim(), budget: i.budget && i.budget > 0 ? Math.round(i.budget) : null, timeline: i.timeline.trim(), decisionMaker: i.decisionMaker.trim() };
  if (i.budget && i.budget > 0 && (deal.stage === "new" || deal.stage === "contacted")) deal.value = Math.round(i.budget);
  deal.rev++;
  emit(d, ctx, { kind: "deal.qualified", entity: "deal", entityId: deal.id, dealId: deal.id, summary: "Updated qualification: need, budget, timeline, decision maker" });

  if (i.advance && rank(deal.stage) < rank("qualified")) {
    const blocked = checkMove(d as CrmData, ctx.bp, ctx.actor, deal as Deal, "qualified");
    if (blocked) return { message: "Qualification saved", notice: blocked, id: deal.id, undoable: true };
    const from = deal.stage;
    enterStage(d, ctx, deal, "qualified", ctx.actor.id);
    emit(d, ctx, { kind: "deal.stage", entity: "deal", entityId: deal.id, dealId: deal.id, summary: `Moved from ${ctx.bp.stages[from]} to ${ctx.bp.stages.qualified}` });
    return { message: `Qualified and moved to ${ctx.bp.stages.qualified}`, detail: `It now appears on the Pipeline board.`, id: deal.id, undoable: true };
  }
  return { message: "Qualification saved", id: deal.id, undoable: true };
};

export interface UpdateDeal {
  dealId: Id;
  rev: number;
  patch: Partial<Pick<Deal, "title" | "value" | "expectedCloseAt" | "contactId">>;
}

export const updateDeal: Recipe<UpdateDeal> = (d, ctx, i) => {
  const deal = getDeal(d, i.dealId);
  if (!deal) return missing(ctx.bp.vocab.deal);
  const perm = editDealProblem(d as CrmData, ctx.actor, deal as Deal, lc(ctx.bp.vocab.deal));
  if (perm) return perm;
  if (deal.rev !== i.rev) {
    return {
      code: "conflict",
      kind: "rule",
      title: "Changed by someone else",
      message: `This ${lc(ctx.bp.vocab.deal)} was updated after you opened it (revision ${deal.rev}, you had ${i.rev}).`,
      remedy: "Reload to see the latest, then make your change again.",
    };
  }
  const changed: string[] = [];
  if (i.patch.title !== undefined && i.patch.title.trim() && i.patch.title.trim() !== deal.title) {
    deal.title = i.patch.title.trim();
    changed.push("title");
  }
  if (i.patch.value !== undefined && i.patch.value !== deal.value) {
    if (i.patch.value < 0) return invalid("Value can't be negative", "Enter the expected value before GST.");
    deal.value = Math.round(i.patch.value);
    changed.push(`value to ${inr(deal.value)}`);
  }
  if (i.patch.expectedCloseAt !== undefined && i.patch.expectedCloseAt !== deal.expectedCloseAt) {
    deal.expectedCloseAt = i.patch.expectedCloseAt;
    changed.push(`close date to ${fmtDate(deal.expectedCloseAt)}`);
  }
  if (i.patch.contactId !== undefined && i.patch.contactId !== deal.contactId) {
    deal.contactId = i.patch.contactId;
    changed.push("contact");
  }
  if (!changed.length) return { message: "No change", silent: true };
  deal.rev++;
  emit(d, ctx, { kind: "deal.updated", entity: "deal", entityId: deal.id, dealId: deal.id, summary: `Changed ${changed.join(", ")}` });
  return { message: "Saved", detail: `Changed ${changed.join(", ")}.`, id: deal.id, undoable: true };
};

export const reassign: Recipe<{ dealId: Id; toId: Id; reason: string }> = (d, ctx, i) => {
  const deal = getDeal(d, i.dealId);
  if (!deal) return missing(ctx.bp.vocab.deal);
  if (!can.reassign(ctx.actor)) {
    return permProblem(d as CrmData, "perm.reassign", "Only a manager can reassign", "Reassigning moves ownership and history, so a sales manager or director does it.", ["manager", "owner"], ctx.actor.id);
  }
  const to = d.users.find((u) => u.id === i.toId);
  if (!to || !isSeller(to)) return invalid("Pick a salesperson", "Only members of the sales team can own deals.");
  if (deal.ownerId === to.id) return { message: "No change", silent: true };
  const from = d.users.find((u) => u.id === deal.ownerId);
  deal.ownerId = to.id;
  deal.assignedReason = `Manual: reassigned by ${ctx.actor.first}${i.reason.trim() ? ` (${i.reason.trim()})` : ""}`;
  deal.rev++;
  let moved = 0;
  for (const a of d.activities) {
    if (a.dealId === deal.id && !a.doneAt) {
      a.ownerId = to.id;
      moved++;
    }
  }
  for (const m of d.commitments) if (m.dealId === deal.id && m.status === "open") m.ownerId = to.id;
  emit(d, ctx, { kind: "deal.assigned", entity: "deal", entityId: deal.id, dealId: deal.id, summary: `Reassigned from ${from?.first} to ${to.first}${i.reason.trim() ? `: ${i.reason.trim()}` : ""}` });
  return { message: `Reassigned to ${to.first}`, detail: `History stays attached. ${moved} planned follow-up${moved === 1 ? "" : "s"} moved to ${to.first}.`, id: deal.id, undoable: true };
};

// ---------------------------------------------------------------- promises

export const addPromise: Recipe<{ dealId: Id; direction: PromiseDirection; text: string; dueAt: Millis }> = (d, ctx, i) => {
  const deal = getDeal(d, i.dealId);
  if (!deal) return missing(ctx.bp.vocab.deal);
  const perm = editDealProblem(d as CrmData, ctx.actor, deal as Deal, lc(ctx.bp.vocab.deal));
  if (perm) return perm;
  if (!i.text.trim()) return invalid("Describe the promise", "For example “Send revised quotation”.");
  const m: Commitment = {
    id: newId(d, "m"), dealId: deal.id, accountId: deal.accountId, direction: i.direction, text: i.text.trim(), ownerId: deal.ownerId,
    createdAt: ctx.now, dueAt: i.dueAt, status: "open", closedAt: null,
  };
  d.commitments.push(m);
  const who = i.direction === "ours" ? "We" : "Customer";
  emit(d, ctx, { kind: "promise.added", entity: "promise", entityId: m.id, dealId: deal.id, summary: `${who} promised: ${m.text} (due ${relDay(m.dueAt, ctx.now).toLowerCase()})` });
  return { message: "Promise added", detail: `Due ${relDay(m.dueAt, ctx.now).toLowerCase()}. It shows on Today until it's kept or broken.`, id: m.id, undoable: true };
};

export const settlePromise: Recipe<{ id: Id; status: "kept" | "broken" }> = (d, ctx, i) => {
  const m = d.commitments.find((x) => x.id === i.id);
  if (!m) return missing("Promise");
  const deal = getDeal(d, m.dealId);
  if (deal) {
    const perm = editDealProblem(d as CrmData, ctx.actor, deal as Deal, lc(ctx.bp.vocab.deal));
    if (perm) return perm;
  }
  m.status = i.status;
  m.closedAt = ctx.now;
  emit(d, ctx, { kind: i.status === "kept" ? "promise.kept" : "promise.broken", entity: "promise", entityId: m.id, dealId: m.dealId, summary: `${i.status === "kept" ? "Kept" : "Broken"}: ${m.text}` });
  return { message: i.status === "kept" ? "Promise kept" : "Marked as broken", id: m.id, undoable: true };
};

// ---------------------------------------------------------------- quotations

/** Seed requirement text "2 × Compact PLC…; 1 × …" becomes draft lines: what was captured flows into the quote. */
function linesFromRequirement(d: D, text: string): QuoteLine[] {
  const out: QuoteLine[] = [];
  for (const part of text.split(";")) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s*×\s*(.+)$/);
    if (!m) continue;
    const p = d.products.find((x) => x.name.toLowerCase() === m[2].trim().toLowerCase() && x.active);
    if (!p) continue;
    out.push({ id: newId(d, "l"), productId: p.id, name: p.name, hsn: p.hsn, unit: p.unit, qty: Number(m[1]), price: p.price, discountPct: 0, gst: p.gst });
  }
  return out;
}

export const createQuote: Recipe<{ dealId: Id }> = (d, ctx, i) => {
  const deal = getDeal(d, i.dealId);
  const v = ctx.bp.vocab;
  if (!deal) return missing(v.deal);
  const perm = editDealProblem(d as CrmData, ctx.actor, deal as Deal, lc(v.deal));
  if (perm) return perm;
  if (isClosed(deal.stage)) {
    return { code: "rule.closed_quote", kind: "rule", title: `This ${lc(v.deal)} is closed`, message: `New ${lc(v.quotes)} can't be raised on a closed ${lc(v.deal)}.`, remedy: "Reopen it first (manager)." };
  }
  const existing = d.quotes.filter((q) => q.dealId === deal.id && q.status === "draft").sort((a, b) => b.version - a.version)[0];
  if (existing) return { message: `Opened draft v${existing.version}`, id: existing.id, silent: true };

  const all = d.quotes.filter((q) => q.dealId === deal.id).sort((a, b) => b.version - a.version);
  const base = liveQuote(d as CrmData, deal.id);
  const account = d.accounts.find((a) => a.id === deal.accountId);
  const q: Quote = {
    id: newId(d, "q"), dealId: deal.id, accountId: deal.accountId, version: (all[0]?.version ?? 0) + 1, number: null, status: "draft",
    lines: base ? base.lines.map((l) => ({ ...l, id: newId(d, "l") })) : linesFromRequirement(d, deal.requirement),
    placeOfSupply: base?.placeOfSupply ?? account?.state ?? ctx.bp.company.state, terms: base?.terms ?? ctx.bp.terms,
    validUntilAt: ctx.now + 30 * DAY, createdBy: ctx.actor.id, createdAt: ctx.now, updatedAt: ctx.now, issuedAt: null, approval: null,
  };
  d.quotes.push(q);
  emit(d, ctx, {
    kind: base ? "quote.revised" : "quote.created", entity: "quote", entityId: q.id, dealId: deal.id,
    summary: base ? `Started v${q.version} from ${base.number}` : `Created draft ${lc(v.quote)} v${q.version}`,
  });
  return {
    message: base ? `Draft v${q.version} started from ${base.number}` : `Draft ${lc(v.quote)} created`,
    detail: !base && q.lines.length ? `${q.lines.length} line${q.lines.length > 1 ? "s" : ""} filled from the captured requirement.` : undefined,
    id: q.id,
  };
};

export interface UpdateQuote {
  quoteId: Id;
  lines?: QuoteLine[];
  placeOfSupply?: string;
  terms?: string;
  validUntilAt?: Millis;
}

export const updateQuote: Recipe<UpdateQuote> = (d, ctx, i) => {
  const q = d.quotes.find((x) => x.id === i.quoteId);
  const v = ctx.bp.vocab;
  if (!q) return missing(v.quote);
  if (q.status !== "draft") {
    return {
      code: "rule.issued_immutable",
      kind: "rule",
      title: `Issued ${lc(v.quotes)} can't be edited`,
      message: `${q.number} was sent to the ${lc(v.account)}. Changing it silently would break the record of what they received.`,
      remedy: "Start a new version instead. The old one stays on file.",
      action: { label: "Start new version", intent: { type: "new-quote", dealId: q.dealId } },
    };
  }
  const deal = getDeal(d, q.dealId);
  if (deal) {
    const perm = editDealProblem(d as CrmData, ctx.actor, deal as Deal, lc(v.deal));
    if (perm) return perm;
  }
  for (const l of i.lines ?? []) {
    if (!(l.qty > 0)) return invalid("Quantity must be above zero", `Check the quantity for “${l.name}”.`);
    if (l.price < 0) return invalid("Price can't be negative", `Check the price for “${l.name}”.`);
    if (l.discountPct < 0 || l.discountPct > 100) return invalid("Discount must be 0–100%", `Check the discount for “${l.name}”.`);
  }
  if (i.lines) q.lines = i.lines;
  if (i.placeOfSupply !== undefined) q.placeOfSupply = i.placeOfSupply;
  if (i.terms !== undefined) q.terms = i.terms;
  if (i.validUntilAt !== undefined) q.validUntilAt = i.validUntilAt;
  q.updatedAt = ctx.now;
  if (deal && rank(deal.stage) < rank("proposal")) deal.value = quoteTotals(q, ctx.bp.company.state).taxable;
  // coalesce: one "updated" fact per editing session (5 minutes) instead of one per keystroke
  const last = [...d.facts].reverse().find((f) => f.entityId === q.id);
  if (!(last && last.kind === "quote.updated" && last.actorId === ctx.actor.id && ctx.now - last.at < 5 * 60_000)) {
    emit(d, ctx, { kind: "quote.updated", entity: "quote", entityId: q.id, dealId: q.dealId, summary: `Edited draft v${q.version}` });
  }
  return { message: "Saved", silent: true, id: q.id };
};

export const requestApproval: Recipe<{ quoteId: Id; note: string }> = (d, ctx, i) => {
  const q = d.quotes.find((x) => x.id === i.quoteId);
  if (!q) return missing(ctx.bp.vocab.quote);
  if (q.status !== "draft") return invalid("Already issued", "Approval is requested on drafts only.");
  const need = approvalNeed(q as Quote, ctx.actor, ctx.bp.company.state);
  if (!need.needed) return { message: "No approval needed", detail: `${pct(need.discountPct)} is within your ${need.limit}% limit. You can issue it now.`, silent: false };
  if (!i.note.trim()) return invalid("Add a reason", "Tell the approver why this discount is needed (competitor price, volume, repeat customer...).");
  const approver = d.users
    .filter((u) => u.id !== ctx.actor.id && (u.role === "manager" || u.role === "owner") && DISCOUNT_LIMIT[u.role] >= need.discountPct)
    .sort((a, b) => DISCOUNT_LIMIT[a.role] - DISCOUNT_LIMIT[b.role])[0];
  q.approval = {
    status: "pending", requestedBy: ctx.actor.id, requestedAt: ctx.now, note: i.note.trim(), discountPct: need.discountPct,
    hash: fingerprint(q as Quote), approverId: null, decidedAt: null, comment: "",
  };
  emit(d, ctx, { kind: "quote.approval_requested", entity: "quote", entityId: q.id, dealId: q.dealId, summary: `Requested approval for ${pct(need.discountPct)} discount on draft v${q.version}` });
  return {
    message: `Approval requested${approver ? ` from ${approver.first}` : ""}`,
    detail: `${pct(need.discountPct)} is above your ${need.limit}% limit. ${approver ? `${approver.first} (${ROLE_LABEL[approver.role].toLowerCase()})` : "A manager"} will see it in Approvals.`,
    id: q.id,
    undoable: true,
  };
};

export const decideApproval: Recipe<{ quoteId: Id; decision: "approved" | "rejected"; comment: string }> = (d, ctx, i) => {
  const q = d.quotes.find((x) => x.id === i.quoteId);
  if (!q || !q.approval) return missing("Approval request");
  const a = q.approval;
  if (a.status !== "pending") return invalid("Already decided", `This request was ${a.status}.`);
  if (a.requestedBy === ctx.actor.id) {
    return permProblem(d as CrmData, "perm.self_approval", "You can't approve your own request", "Approvals always need a second person, so every discount has a checker.", ["owner", "manager"], ctx.actor.id);
  }
  if (!can.approve(ctx.actor, a.discountPct)) {
    return permProblem(
      d as CrmData,
      "perm.approval_limit",
      `${a.discountPct}% is above your approval limit`,
      `${ROLE_LABEL[ctx.actor.role]}s can approve up to ${DISCOUNT_LIMIT[ctx.actor.role]}%.`,
      a.discountPct > DISCOUNT_LIMIT.manager ? ["owner"] : ["manager", "owner"],
      ctx.actor.id,
    );
  }
  if (a.hash !== fingerprint(q as Quote)) {
    return {
      code: "rule.approval_stale",
      kind: "rule",
      title: "Changed after the request",
      message: `The ${lc(ctx.bp.vocab.quote)} was edited after approval was requested, so the request no longer matches what would be issued.`,
      remedy: "Ask the requester to send a fresh request.",
    };
  }
  if (i.decision === "rejected" && !i.comment.trim()) return invalid("Add a comment", "Tell the requester why, so they can revise the offer.");
  a.status = i.decision;
  a.approverId = ctx.actor.id;
  a.decidedAt = ctx.now;
  a.comment = i.comment.trim();
  const who = d.users.find((u) => u.id === a.requestedBy);
  emit(d, ctx, {
    kind: i.decision === "approved" ? "quote.approved" : "quote.rejected", entity: "quote", entityId: q.id, dealId: q.dealId,
    summary: `${i.decision === "approved" ? "Approved" : "Declined"} ${pct(a.discountPct)} discount on draft v${q.version}${a.comment ? `: “${a.comment}”` : ""}`,
  });
  return {
    message: i.decision === "approved" ? "Approved" : "Declined",
    detail: i.decision === "approved" ? `${who?.first} can issue it now. The approval is locked to this exact content (${a.hash}).` : `${who?.first} will see your comment.`,
    id: q.id,
    undoable: true,
  };
};

export const issueQuote: Recipe<{ quoteId: Id }> = (d, ctx, i) => {
  const q = d.quotes.find((x) => x.id === i.quoteId);
  const v = ctx.bp.vocab;
  if (!q) return missing(v.quote);
  if (q.status !== "draft") return invalid("Already issued", `${q.number} was issued earlier.`);
  const deal = getDeal(d, q.dealId);
  if (!deal) return missing(v.deal);
  const perm = editDealProblem(d as CrmData, ctx.actor, deal as Deal, lc(v.deal));
  if (perm) return perm;
  if (!q.lines.length) return invalid(`Add at least one line`, `${article(v.quote).replace(/^a/, "A")} ${lc(v.quote)} needs at least one ${lc(v.product)}.`);
  const need = approvalNeed(q as Quote, ctx.actor, ctx.bp.company.state);
  if (need.needed) {
    const pending = q.approval?.status === "pending" && q.approval.hash === fingerprint(q as Quote);
    return {
      code: "rule.discount_limit",
      kind: "rule",
      title: pending ? "Waiting for approval" : `Discount above your ${need.limit}% limit`,
      message: pending
        ? `The ${pct(need.discountPct)} discount was sent for approval. It can be issued once a manager approves it.`
        : `This ${lc(v.quote)} gives ${pct(need.discountPct)} off. ${ROLE_LABEL[ctx.actor.role]}s can issue up to ${need.limit}% without approval.`,
      remedy: pending ? "You'll see the decision here and on Today." : "Request approval, or reduce the discount.",
    };
  }
  const now = ctx.now;
  const fy = fyLabel(now);
  if (d.workspace.seq.quoteFy !== fy) {
    d.workspace.seq.quoteFy = fy;
    d.workspace.seq.quote = 0;
  }
  const n = ++d.workspace.seq.quote;
  q.number = quoteNumber(n, now);
  q.status = "issued";
  q.issuedAt = now;
  q.updatedAt = now;
  for (const other of d.quotes) if (other.dealId === q.dealId && other.id !== q.id && other.status === "issued") other.status = "superseded";
  deal.value = quoteTotals(q, ctx.bp.company.state).taxable;
  deal.lastActivityAt = now;
  deal.rev++;
  emit(d, ctx, { kind: "quote.issued", entity: "quote", entityId: q.id, dealId: q.dealId, summary: `Issued ${q.number} (v${q.version}) for ${inr(quoteTotals(q, ctx.bp.company.state).grand)}` });
  let auto: string | undefined;
  if (rank(deal.stage) < rank("proposal")) {
    const from = deal.stage;
    enterStage(d, ctx, deal, "proposal", "automation");
    emit(d, ctx, { actorId: "automation", kind: "deal.stage", entity: "deal", entityId: deal.id, dealId: deal.id, summary: `Moved from ${ctx.bp.stages[from]} to ${ctx.bp.stages.proposal} automatically: ${lc(v.quote)} issued` });
    auto = `${v.deal} moved to ${ctx.bp.stages.proposal} automatically.`;
  }
  // automation: plan a follow-up two working days later
  const follow = now + 2 * DAY;
  d.activities.push({
    id: newId(d, "t"), dealId: deal.id, accountId: deal.accountId, type: "call", subject: `Follow up on ${q.number}`, notes: "",
    ownerId: deal.ownerId, createdAt: now, dueAt: follow, doneAt: null,
  });
  emit(d, ctx, { actorId: "automation", kind: "activity.planned", entity: "deal", entityId: deal.id, dealId: deal.id, summary: `Planned a follow-up call on ${q.number} for ${fmtDate(follow)}` });
  return {
    message: `Issued ${q.number}`,
    detail: [auto, `A follow-up call is planned for ${relDay(follow, now).toLowerCase()}.`].filter(Boolean).join(" "),
    id: q.id,
    undoable: true,
  };
};

// ---------------------------------------------------------------- catalogue

export const setProductActive: Recipe<{ productId: Id; active: boolean }> = (d, ctx, i) => {
  const p = d.products.find((x) => x.id === i.productId);
  if (!p) return missing(ctx.bp.vocab.product);
  if (!can.manageCatalog(ctx.actor)) {
    return permProblem(d as CrmData, "perm.catalog", `Only sales operations manage ${lc(ctx.bp.vocab.products)}`, `Prices and availability are controlled by sales operations, so ${lc(ctx.bp.vocab.quotes)} stay consistent.`, ["ops", "owner"], ctx.actor.id);
  }
  p.active = i.active;
  emit(d, ctx, { kind: "product.updated", entity: "product", entityId: p.id, dealId: null, summary: `${i.active ? "Activated" : "Deactivated"} ${p.code} ${p.name}` });
  return { message: i.active ? `${p.code} is active` : `${p.code} deactivated`, detail: i.active ? undefined : `It can't be added to new ${lc(ctx.bp.vocab.quotes)}.`, id: p.id, undoable: true };
};

/** Next follow-up suggestions used by the reschedule menu */
export const snoozeOptions = (now: Millis) => {
  const t = new Date(now);
  const tomorrow = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 10, 0).getTime();
  const nextWeek = new Date(t.getFullYear(), t.getMonth(), t.getDate() + ((8 - t.getDay()) % 7 || 7), 10, 0).getTime();
  const later = now + 3 * HOUR;
  return [
    { label: "In 3 hours", at: later },
    { label: "Tomorrow, 10 am", at: tomorrow },
    { label: "Next Monday, 10 am", at: nextWeek },
  ];
};

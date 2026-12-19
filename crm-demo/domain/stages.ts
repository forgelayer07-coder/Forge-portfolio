/**
 * The stage machine. Stage ids are fixed; blueprints only rename them.
 * Moving forward checks every entry rule between the current stage and the target, so skipping a stage can't skip
 * its rule. Moving back is allowed. Won / lost are closed: only a manager can reopen.
 */
import type { Blueprint } from "./blueprints";
import { article, lc } from "./blueprints";
import { editDealProblem, permProblem, can, type Problem } from "./policy";
import type { ActivityType, CrmData, Deal, Quote, StageId, User, Qualification } from "./types";

export const STAGE_ORDER: StageId[] = ["new", "contacted", "qualified", "analysis", "proposal", "negotiation", "won", "lost"];
export const OPEN_STAGES: StageId[] = ["new", "contacted", "qualified", "analysis", "proposal", "negotiation"];
/** Shown on the Enquiries screen */
export const LEAD_STAGES: StageId[] = ["new", "contacted"];
/** Shown as columns on the Pipeline board */
export const BOARD_STAGES: StageId[] = ["qualified", "analysis", "proposal", "negotiation"];

/** Win probability by stage, used for the weighted forecast. */
export const PROBABILITY: Record<StageId, number> = {
  new: 5, contacted: 10, qualified: 25, analysis: 40, proposal: 60, negotiation: 80, won: 100, lost: 0,
};

/** Days without activity before an open deal counts as stalled. */
export const STALL_DAYS: Record<StageId, number> = {
  new: 1, contacted: 4, qualified: 10, analysis: 10, proposal: 7, negotiation: 6, won: 0, lost: 0,
};

export const isOpen = (s: StageId) => s !== "won" && s !== "lost";
export const isClosed = (s: StageId) => !isOpen(s);
/** Position in the journey; lost sorts with won at the end. */
export const rank = (s: StageId) => (s === "lost" ? 6 : STAGE_ORDER.indexOf(s));

export const CONTACT_TYPES: ReadonlySet<ActivityType> = new Set<ActivityType>(["call", "meeting", "visit", "email", "whatsapp"]);

export function missingQualification(q: Qualification): string[] {
  const miss: string[] = [];
  if (!q.need.trim()) miss.push("need");
  if (!q.budget || q.budget <= 0) miss.push("budget");
  if (!q.timeline.trim()) miss.push("timeline");
  if (!q.decisionMaker.trim()) miss.push("decision maker");
  return miss;
}

export const hasContact = (data: CrmData, dealId: string) =>
  data.activities.some((a) => a.dealId === dealId && a.doneAt !== null && CONTACT_TYPES.has(a.type));

/** The quote the customer currently holds (issued or accepted), if any. */
export const liveQuote = (data: CrmData, dealId: string): Quote | undefined =>
  data.quotes
    .filter((q) => q.dealId === dealId && (q.status === "issued" || q.status === "accepted"))
    .sort((a, b) => b.version - a.version)[0];

export const latestDraft = (data: CrmData, dealId: string): Quote | undefined =>
  data.quotes.filter((q) => q.dealId === dealId && q.status === "draft").sort((a, b) => b.version - a.version)[0];

const joinList = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** Entry rule for one stage. Returns null when the deal may enter it. */
function entryRule(data: CrmData, bp: Blueprint, deal: Deal, stage: StageId): Problem | null {
  const v = bp.vocab;
  switch (stage) {
    case "contacted":
      if (hasContact(data, deal.id)) return null;
      return {
        code: "rule.first_contact",
        kind: "rule",
        title: "Log the first contact",
        message: `${bp.stages.contacted} needs at least one logged call, meeting, email, WhatsApp or ${lc(bp.visit)}.`,
        remedy: "Log the conversation you had, then move it.",
        action: { label: "Log activity", intent: { type: "log-activity", dealId: deal.id } },
      };
    case "qualified": {
      const miss = missingQualification(deal.qualification);
      if (!miss.length) return null;
      return {
        code: "rule.qualification",
        kind: "rule",
        title: "Qualification isn't complete",
        message: `To enter ${bp.stages.qualified}, record the need, budget, timeline and decision maker. Missing: ${joinList(miss)}.`,
        remedy: "Fill in the missing details (it takes under a minute).",
        action: { label: "Qualify now", intent: { type: "qualify", dealId: deal.id } },
      };
    }
    case "proposal":
    case "won": {
      if (liveQuote(data, deal.id)) return null;
      const draft = latestDraft(data, deal.id);
      return {
        code: "rule.quote_issued",
        kind: "rule",
        title: `No ${lc(v.quote)} issued yet`,
        message:
          stage === "won"
            ? `${article(v.deal).replace(/^a/, "A")} ${lc(v.deal)} is won against an issued ${lc(v.quote)}, so the price the ${lc(v.account)} accepted is on record.`
            : `${bp.stages.proposal} starts when ${article(v.quote)} ${lc(v.quote)} has been issued to the ${lc(v.account)}.`,
        remedy: draft ? `Finish the draft ${lc(v.quote)} and issue it.` : `Create ${article(v.quote)} ${lc(v.quote)} and issue it.`,
        action: draft
          ? { label: `Open draft v${draft.version}`, intent: { type: "open-quote", quoteId: draft.id } }
          : { label: `Create ${lc(v.quote)}`, intent: { type: "new-quote", dealId: deal.id } },
      };
    }
    default:
      return null;
  }
}

/**
 * Can `actor` move `deal` to `to`? Returns the first Problem, or null.
 * "lost" also needs a reason, which the command checks (the UI asks for it first).
 */
export function checkMove(data: CrmData, bp: Blueprint, actor: User, deal: Deal, to: StageId): Problem | null {
  if (deal.stage === to) return null;
  const perm = editDealProblem(data, actor, deal, lc(bp.vocab.deal));
  if (perm) return perm;

  if (isClosed(deal.stage)) {
    if (isClosed(to)) {
      return {
        code: "rule.closed",
        kind: "rule",
        title: `This ${lc(bp.vocab.deal)} is already ${bp.stages[deal.stage].toLowerCase()}`,
        message: `Reopen it to an open stage first. Closed outcomes are never overwritten, so reports stay true.`,
        remedy: "Move it back to an open stage, then close it again.",
      };
    }
    if (!can.reopen(actor)) {
      return permProblem(
        data,
        "perm.reopen",
        `Only a manager can reopen a ${lc(bp.vocab.deal)}`,
        `Reopening changes reported results, so it needs a sales manager or director.`,
        ["manager", "owner"],
        actor.id,
      );
    }
    return null;
  }

  if (to === "lost") return null;

  const from = rank(deal.stage);
  const target = rank(to);
  if (target < from) return null; // moving back is always allowed

  const path = to === "won" ? [...OPEN_STAGES.slice(from + 1), "won" as StageId] : STAGE_ORDER.slice(from + 1, target + 1);
  for (const s of path) {
    const p = entryRule(data, bp, deal, s);
    if (p) return p;
  }
  return null;
}

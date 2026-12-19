/**
 * Who may do what. Every check returns a Problem that explains the rule and the remedy, so the UI never shows a
 * dead button or a bare "not allowed". (The real product enforces the same checks on the server.)
 */
import type { CrmData, Deal, Id, Role, User } from "./types";

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Director",
  manager: "Sales manager",
  exec: "Sales executive",
  ops: "Sales operations",
};

/** Highest discount (percent of gross) a role may give without approval. */
export const DISCOUNT_LIMIT: Record<Role, number> = { exec: 5, manager: 12, ops: 0, owner: 100 };

export const ROLE_SUMMARY: Record<Role, string> = {
  owner: "Everything, any discount, approves quotations",
  manager: "Whole team's records, discounts up to 12%, approves quotations",
  exec: "Own records, discounts up to 5%",
  ops: "Products and prices, read-only on deals",
};

/** Something the UI can do to fix a problem, attached to a notice as a button. */
export type UiIntent =
  | { type: "qualify"; dealId: Id }
  | { type: "log-activity"; dealId: Id }
  | { type: "new-quote"; dealId: Id }
  | { type: "open-quote"; quoteId: Id }
  | { type: "open-deal"; dealId: Id }
  | { type: "lost-reason"; dealId: Id }
  | { type: "switch-user"; userId: Id };

export interface Problem {
  code: string;
  /** rule = business rule, perm = permission */
  kind: "rule" | "perm";
  title: string;
  message: string;
  remedy: string;
  action?: { label: string; intent: UiIntent };
}

const isLead = (u: User) => u.role === "owner" || u.role === "manager";

export const can = {
  editDeal: (u: User, d: Deal) => isLead(u) || (u.role === "exec" && d.ownerId === u.id),
  reassign: (u: User) => isLead(u),
  reopen: (u: User) => isLead(u),
  manageCatalog: (u: User) => u.role === "owner" || u.role === "ops",
  approve: (u: User, discountPct: number) => isLead(u) && DISCOUNT_LIMIT[u.role] >= discountPct,
};

/** First teammate with one of the roles: used to suggest "switch to Karthik to try this". */
export function someoneWho(data: CrmData, roles: Role[], notId?: Id): User | undefined {
  for (const r of roles) {
    const u = data.users.find((x) => x.role === r && x.id !== notId);
    if (u) return u;
  }
  return undefined;
}

export function permProblem(
  data: CrmData,
  code: string,
  title: string,
  message: string,
  roles: Role[],
  actorId?: Id,
): Problem {
  const who = someoneWho(data, roles, actorId);
  return {
    code,
    kind: "perm",
    title,
    message,
    remedy: who ? `Ask ${who.first} (${ROLE_LABEL[who.role].toLowerCase()}), or switch to them from “Acting as” to try it.` : "Ask your manager.",
    action: who ? { label: `Act as ${who.first}`, intent: { type: "switch-user", userId: who.id } } : undefined,
  };
}

export function editDealProblem(data: CrmData, actor: User, deal: Deal, noun: string): Problem | null {
  if (can.editDeal(actor, deal)) return null;
  const owner = data.users.find((u) => u.id === deal.ownerId);
  if (actor.role === "ops") {
    return permProblem(data, "perm.ops_readonly", "Read-only for sales operations", `Sales operations can view ${noun}s but not change them.`, ["manager", "owner"], actor.id);
  }
  return permProblem(
    data,
    "perm.not_owner",
    `This ${noun} belongs to ${owner?.first ?? "a colleague"}`,
    `Sales executives can change only their own ${noun}s. ${owner?.first ?? "The owner"} or a manager can make this change.`,
    ["manager", "owner"],
    actor.id,
  );
}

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
  store: "Store keeper",
  purchase: "Purchase officer",
  production: "Production supervisor",
  qc: "QC inspector",
  accounts: "Accounts",
};

/** Highest discount (percent of gross) a role may give without approval. Operations roles don't sell. */
export const DISCOUNT_LIMIT: Record<Role, number> = {
  exec: 5, manager: 12, ops: 0, owner: 100, store: 0, purchase: 0, production: 0, qc: 0, accounts: 0,
};

export const ROLE_SUMMARY: Record<Role, string> = {
  owner: "Everything, any discount, approves quotations and purchases",
  manager: "Whole team's records, discounts up to 12%, approves quotations",
  exec: "Own records, discounts up to 5%",
  ops: "Products and prices, read-only on deals",
  store: "Receives goods, packs orders, requests stock adjustments",
  purchase: "Raises purchase orders, up to ₹2 lakh without approval",
  production: "Plans and starts work orders, records each station",
  qc: "Inspects finished batches: pass, rework or scrap",
  accounts: "Dispatch with invoice and e-way bill, payments, Tally",
};

/** People who sell and can own a deal. */
export const SALES_ROLES: readonly Role[] = ["owner", "manager", "exec"];
export const isSeller = (u: Pick<User, "role">) => SALES_ROLES.includes(u.role);
/** Operations (ERP) roles */
export const OPS_ROLES: readonly Role[] = ["store", "purchase", "production", "qc", "accounts"];
export const isOpsRole = (r: Role) => OPS_ROLES.includes(r);

/** Something the UI can do to fix a problem, attached to a notice as a button. */
export type UiIntent =
  | { type: "qualify"; dealId: Id }
  | { type: "log-activity"; dealId: Id }
  | { type: "new-quote"; dealId: Id }
  | { type: "open-quote"; quoteId: Id }
  | { type: "open-deal"; dealId: Id }
  | { type: "lost-reason"; dealId: Id }
  | { type: "switch-user"; userId: Id }
  // operations
  | { type: "open-so"; soId: Id }
  | { type: "open-wo"; woId: Id }
  | { type: "open-po"; poId: Id }
  | { type: "open-item"; itemId: Id }
  | { type: "open-shipment"; shipmentId: Id }
  | { type: "open-invoice"; invoiceId: Id }
  | { type: "receive"; poId: Id }
  | { type: "buy"; itemIds: Id[] }
  | { type: "release-hold"; soId: Id }
  | { type: "record-payment"; invoiceId: Id }
  | { type: "start-wo"; woId: Id }
  | { type: "record-stage"; woId: Id }
  | { type: "inspect"; inspectionId: Id }
  | { type: "pack"; soId: Id }
  | { type: "dispatch"; shipmentId: Id }
  | { type: "deliver"; shipmentId: Id }
  | { type: "advance-shipment"; shipmentId: Id }
  | { type: "decide-adjustment"; adjustmentId: Id }
  | { type: "export-tally" };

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
  if (!isSeller(actor)) {
    const who = ROLE_LABEL[actor.role];
    return permProblem(data, "perm.ops_readonly", `Read-only for ${who.toLowerCase()}`, `${who} can view ${noun}s but not change them. The sales team owns them.`, ["manager", "owner"], actor.id);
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

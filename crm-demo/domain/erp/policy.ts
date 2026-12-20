/**
 * Operations permissions. Each department does its own step, and a refusal always names who can do it and offers to
 * act as them (the demo's "Acting as"). The real product enforces the same matrix on the server.
 */
import { permProblem, type Problem } from "../policy";
import type { CrmData, Role, User } from "../types";

export type OpsAction =
  | "receive" | "buy" | "approvePo" | "adjust" | "approveAdjust" | "produce" | "inspect" | "pack" | "dispatch" | "deliver"
  | "pay" | "release" | "export" | "cancelSo";

/** Who may do what. The first role listed is the one suggested when someone else tries. */
export const OPS_CAN: Record<OpsAction, Role[]> = {
  receive: ["store", "owner"],
  buy: ["purchase", "owner"],
  approvePo: ["owner"],
  adjust: ["store", "owner"],
  approveAdjust: ["owner"],
  produce: ["production", "owner"],
  // quality is independent of production, so not even the director overrides an inspection
  inspect: ["qc"],
  pack: ["store", "owner"],
  dispatch: ["accounts", "owner"],
  deliver: ["store", "accounts", "owner"],
  pay: ["accounts", "owner"],
  release: ["accounts", "owner"],
  export: ["accounts", "owner"],
  cancelSo: ["owner", "manager"],
};

const TEXT: Record<OpsAction, [title: string, why: string]> = {
  receive: ["Stores receive goods", "The store keeper counts what arrives against the purchase order, so stock matches the shelf."],
  buy: ["Purchase raises orders", "Purchase orders commit company money, so the purchase officer raises them."],
  approvePo: ["The director approves this", "Purchase orders above the purchase officer's limit need the director's approval."],
  adjust: ["Stores request adjustments", "Stock corrections start with the store keeper's physical count."],
  approveAdjust: ["The director approves this", "Stock adjustments change the books, so a second person approves them."],
  produce: ["Production runs the shop floor", "Work orders are started and recorded by the production supervisor."],
  inspect: ["Only QC decides", "Quality is independent of production: only the QC inspector passes or rejects a batch."],
  pack: ["Stores pack orders", "The store keeper picks and packs from the godown."],
  dispatch: ["Accounts dispatches", "Dispatch raises the tax invoice and e-way bill, so accounts does it."],
  deliver: ["Operations confirms delivery", "Stores or accounts record the proof of delivery."],
  pay: ["Accounts records payments", "Money received is matched to invoices by accounts."],
  release: ["Accounts releases credit holds", "Shipping to a customer with overdue payments is an accounts decision."],
  export: ["Accounts exports to Tally", "Accounts sends invoices to the books."],
  cancelSo: ["Sales management cancels orders", "Cancelling a customer's order is a sales manager or director decision."],
};

export function opsProblem(data: CrmData, actor: User, action: OpsAction): Problem | null {
  if (OPS_CAN[action].includes(actor.role)) return null;
  const [title, why] = TEXT[action];
  return permProblem(data, `perm.${action}`, title, why, OPS_CAN[action], actor.id);
}

export const canOps = (actor: Pick<User, "role">, action: OpsAction) => OPS_CAN[action].includes(actor.role);

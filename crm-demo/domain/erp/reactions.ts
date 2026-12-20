/**
 * How Operations reacts to the CRM, inside the same unit of work (see Reaction in ../commands).
 *
 * - A won deal opens its sales order straight away, so sales never re-keys an order.
 * - Reopening a won deal cancels its order if nothing has happened on it yet; if work, goods or money have moved,
 *   the reopen is refused (vetoed), so the two modules can never disagree.
 */
import { lc } from "../blueprints";
import { isProblem, type Reaction } from "../commands";
import { cancelOrder, orderFromDeal } from "./commands";

const openOrderOnWin: Reaction = (d, ctx, fact) => {
  if (fact.kind !== "deal.won" || !d.erp || !fact.dealId) return;
  const r = orderFromDeal(d, ctx, { dealId: fact.dealId });
  // a win is never blocked by operations: say what happened, and the order can be opened from the deal later
  if (isProblem(r)) return { note: `The sales order wasn't opened (${r.title.toLowerCase()}).` };
  if (r.silent) return;
  return { note: r.detail ?? r.message, link: r.link };
};

const guardReopen: Reaction = (d, ctx, fact) => {
  if (fact.kind !== "deal.reopened" || !d.erp || !fact.dealId) return;
  const so = d.erp.salesOrders.find((s) => s.dealId === fact.dealId && s.status === "open");
  if (!so) return;
  const r = cancelOrder(d, ctx, { soId: so.id, reason: `${ctx.bp.vocab.deal} reopened`, by: "automation" });
  if (isProblem(r)) {
    return {
      ...r,
      code: "rule.reopen_order_moving",
      title: `Can't reopen: ${so.number} is already moving`,
      remedy: `Finish the order, or reverse that step and cancel ${so.number} first. Then the ${lc(ctx.bp.vocab.deal)} can be reopened.`,
    };
  }
  return { note: `${so.number} was cancelled: nothing had started on it.` };
};

/** Every reaction Operations registers with the platform */
export const ERP_REACTIONS: readonly Reaction[] = [openOrderOnWin, guardReopen];

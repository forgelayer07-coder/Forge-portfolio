/**
 * Receivables: what each invoice is worth, what has been paid against it, and what is overdue.
 * Paid amounts come from receipt allocations (never a stored "paid" flag), so an invoice's state always matches the
 * money actually received.
 */
import type { QuoteTotals } from "../quote";
import type { Id, Millis, Paise } from "../types";
import { docTotals, invoiceState } from "./docs";
import type { ErpData, Invoice } from "./types";

const totalsCache = new WeakMap<Invoice, QuoteTotals>();
export function invoiceTotals(inv: Invoice, sellerState: string): QuoteTotals {
  let t = totalsCache.get(inv);
  if (!t) {
    t = docTotals(inv, sellerState);
    totalsCache.set(inv, t);
  }
  return t;
}

const paidCache = new WeakMap<ErpData["receipts"], Map<Id, Paise>>();
/** Amount allocated to each invoice from receipts */
export function paidMap(erp: ErpData): Map<Id, Paise> {
  let m = paidCache.get(erp.receipts);
  if (!m) {
    m = new Map();
    for (const r of erp.receipts) for (const a of r.allocations) m.set(a.invoiceId, (m.get(a.invoiceId) ?? 0) + a.amount);
    paidCache.set(erp.receipts, m);
  }
  return m;
}

export const paidOn = (erp: ErpData, invoiceId: Id) => paidMap(erp).get(invoiceId) ?? 0;

export function invoiceStatus(erp: ErpData, inv: Invoice, sellerState: string, now: Millis) {
  const totals = invoiceTotals(inv, sellerState);
  const paid = paidOn(erp, inv.id);
  return { totals, paid, ...invoiceState(totals.grand, paid, inv.dueAt, now) };
}

/** Money received but not yet matched to an invoice (advances), per receipt */
export const unapplied = (r: ErpData["receipts"][number]) => r.amount - r.allocations.reduce((s, a) => s + a.amount, 0);

/** The customer's invoices overdue by more than minDays, oldest first */
export function overdueFor(erp: ErpData, accountId: Id, sellerState: string, now: Millis, minDays: number) {
  return erp.invoices
    .filter((i) => i.accountId === accountId)
    .map((inv) => ({ inv, s: invoiceStatus(erp, inv, sellerState, now) }))
    .filter(({ s }) => s.key === "overdue" && s.daysOver > minDays)
    .sort((a, b) => b.s.daysOver - a.s.daysOver);
}

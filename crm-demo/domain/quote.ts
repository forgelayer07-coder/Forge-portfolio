/**
 * Quotation maths and lifecycle.
 *  - Integer paise throughout; tax is rounded per line, grand total rounded to the rupee with an explicit round-off.
 *  - Same state as the seller: CGST + SGST (half each). Other state: IGST.
 *  - An approval is pinned to a content fingerprint: change the quote after approval and the approval goes stale.
 *  - Numbers (QT/26-27/0041) are assigned only at issue, per Indian financial year.
 */
import { fyLabel } from "./dates";
import { DISCOUNT_LIMIT } from "./policy";
import type { Millis, Paise, Quote, QuoteLine, User } from "./types";

export interface LineTotals {
  gross: Paise;
  discount: Paise;
  taxable: Paise;
  tax: Paise;
}

export interface QuoteTotals {
  gross: Paise;
  discount: Paise;
  taxable: Paise;
  cgst: Paise;
  sgst: Paise;
  igst: Paise;
  tax: Paise;
  roundOff: Paise;
  grand: Paise;
  /** Effective discount as a percent of gross, 2 decimals */
  discountPct: number;
  interState: boolean;
  /** Taxable value and tax grouped by GST rate, for the tax summary table */
  byRate: { rate: number; taxable: Paise; tax: Paise }[];
}

export function lineTotals(l: Pick<QuoteLine, "qty" | "price" | "discountPct" | "gst">): LineTotals {
  const gross = Math.round(l.price * l.qty);
  const discount = Math.round((gross * l.discountPct) / 100);
  const taxable = gross - discount;
  const tax = Math.round((taxable * l.gst) / 100);
  return { gross, discount, taxable, tax };
}

export function quoteTotals(q: Pick<Quote, "lines" | "placeOfSupply">, sellerState: string): QuoteTotals {
  const interState = q.placeOfSupply.trim().toLowerCase() !== sellerState.trim().toLowerCase();
  let gross = 0, discount = 0, taxable = 0, cgst = 0, sgst = 0, igst = 0;
  const rates = new Map<number, { taxable: Paise; tax: Paise }>();
  for (const l of q.lines) {
    const t = lineTotals(l);
    gross += t.gross;
    discount += t.discount;
    taxable += t.taxable;
    let lineTax: number;
    if (interState) {
      lineTax = t.tax;
      igst += lineTax;
    } else {
      const half = Math.round((t.taxable * l.gst) / 200);
      cgst += half;
      sgst += half;
      lineTax = half * 2;
    }
    const r = rates.get(l.gst) ?? { taxable: 0, tax: 0 };
    r.taxable += t.taxable;
    r.tax += lineTax;
    rates.set(l.gst, r);
  }
  const tax = cgst + sgst + igst;
  const exact = taxable + tax;
  const grand = Math.round(exact / 100) * 100;
  return {
    gross,
    discount,
    taxable,
    cgst,
    sgst,
    igst,
    tax,
    roundOff: grand - exact,
    grand,
    discountPct: gross ? Math.round((discount / gross) * 10000) / 100 : 0,
    interState,
    byRate: [...rates.entries()].sort((a, b) => a[0] - b[0]).map(([rate, v]) => ({ rate, ...v })),
  };
}

/** FNV-1a 32-bit over the quote's commercial content. Stable, order-sensitive, 8 hex chars. */
export function fingerprint(q: Pick<Quote, "lines" | "placeOfSupply" | "terms" | "validUntilAt">): string {
  const body = JSON.stringify([
    q.lines.map((l) => [l.productId, l.qty, l.price, l.discountPct, l.gst]),
    q.placeOfSupply,
    q.terms,
    Math.floor(q.validUntilAt / 86_400_000),
  ]);
  let h = 0x811c9dc5;
  for (let i = 0; i < body.length; i++) {
    h ^= body.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export const quoteNumber = (seq: number, at: Millis) => `QT/${fyLabel(at)}/${String(seq).padStart(4, "0")}`;

/** Approval decision still applies to this exact content. */
export const approvalValid = (q: Quote) => q.approval?.status === "approved" && q.approval.hash === fingerprint(q);

export type QuoteState =
  | "draft"
  | "awaiting"
  | "approved"
  | "stale"
  | "rejected"
  | "issued"
  | "accepted"
  | "declined"
  | "superseded";

export type Tone = "neutral" | "info" | "ok" | "warn" | "danger" | "accent" | "violet";

export function quoteState(q: Quote): { key: QuoteState; label: string; tone: Tone } {
  switch (q.status) {
    case "issued":
      return { key: "issued", label: "Issued", tone: "info" };
    case "accepted":
      return { key: "accepted", label: "Accepted", tone: "ok" };
    case "declined":
      return { key: "declined", label: "Declined", tone: "danger" };
    case "superseded":
      return { key: "superseded", label: "Superseded", tone: "neutral" };
  }
  const a = q.approval;
  if (a?.status === "pending") {
    return a.hash === fingerprint(q)
      ? { key: "awaiting", label: "Awaiting approval", tone: "violet" }
      : { key: "stale", label: "Changed after request", tone: "warn" };
  }
  if (a?.status === "approved") {
    return approvalValid(q)
      ? { key: "approved", label: "Approved", tone: "ok" }
      : { key: "stale", label: "Changed after approval", tone: "warn" };
  }
  if (a?.status === "rejected") return { key: "rejected", label: "Approval declined", tone: "danger" };
  return { key: "draft", label: `Draft v${q.version}`, tone: "neutral" };
}

/** Does issuing this draft need someone else's approval? */
export function approvalNeed(q: Quote, actor: User, sellerState: string) {
  const t = quoteTotals(q, sellerState);
  const limit = DISCOUNT_LIMIT[actor.role];
  return { discountPct: t.discountPct, limit, needed: t.discountPct > limit && !approvalValid(q) };
}

/** Display name: the number once issued, "Draft v2" before. */
export const quoteLabel = (q: Quote) => q.number ?? `Draft v${q.version}`;

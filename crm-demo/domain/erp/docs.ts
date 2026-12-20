/**
 * Documents: numbering, totals and the paperwork rules (GST, e-way bill, Tally export).
 * Totals reuse the quotation maths (integer paise, per-line tax, CGST + SGST within the state, IGST across states), so
 * an invoice for a whole order always equals the accepted quotation to the paisa.
 */
import { fyLabel } from "../dates";
import { inWords } from "../money";
import { quoteTotals, type QuoteTotals } from "../quote";
import type { Millis, Paise } from "../types";
import type { Checkpoint, Invoice, PurchaseOrder, SalesOrder } from "./types";

export const soNumber = (n: number) => `SO-${n}`;
export const woNumber = (n: number) => `WO-${n}`;
export const poNumber = (n: number) => `PO-${n}`;
export const grnNumber = (n: number) => `GRN-${n}`;
export const qcNumber = (n: number) => `QC-${n}`;
export const rctNumber = (n: number) => `RCT-${n}`;
export const adjNumber = (n: number) => `ADJ-${n}`;
export const invoiceNumber = (n: number, at: Millis) => `INV/${fyLabel(at)}/${String(n).padStart(4, "0")}`;
/** SH-2041-1: the order's number and the shipment count, so a shipment always says which order it belongs to */
export const shipmentNumber = (so: Pick<SalesOrder, "number">, n: number) => `SH-${so.number.replace(/^SO-/, "")}-${n}`;

/** Order and invoice totals, same rules as a quotation */
export const docTotals = (doc: Pick<Invoice, "lines" | "placeOfSupply">, sellerState: string): QuoteTotals => quoteTotals(doc, sellerState);

/** Purchase order totals: the supplier is the seller, we are the place of supply. */
export function poTotals(po: Pick<PurchaseOrder, "lines">, supplierState: string, ourState: string): QuoteTotals {
  return quoteTotals(
    {
      lines: po.lines.map((l) => ({ id: l.id, productId: l.itemId, name: "", hsn: "", unit: "", qty: l.qty, price: l.rate, discountPct: 0, gst: l.gst })),
      placeOfSupply: ourState,
    },
    supplierState,
  );
}

/** Taxable value of a purchase order (approval limits are set before GST) */
export const poValue = (po: Pick<PurchaseOrder, "lines">) => po.lines.reduce((s, l) => s + l.qty * l.rate, 0);

/** E-way bill: needed for a consignment of goods above ₹50,000 (including tax). */
export const EWAY_LIMIT: Paise = 50_000_00;
export const needsEwayBill = (goodsValue: Paise) => goodsValue > EWAY_LIMIT;

/** Simulated 12-digit e-way bill number, deterministic from the shipment */
export function ewayNumber(seed: number): string {
  let x = (seed * 2654435761) >>> 0;
  const digits = [String(3 + (x % 6))];
  for (let i = 0; i < 11; i++) {
    x = (Math.imul(x ^ (x >>> 13), 1274126177) + i) >>> 0;
    digits.push(String(x % 10));
  }
  const s = digits.join("");
  return `${s.slice(0, 4)} ${s.slice(4, 8)} ${s.slice(8)}`;
}

/** Simulated route checkpoints from the factory to the customer (the GPS feed is part of the simulation). */
export function routeFor(fromCity: string, toCity: string, toState: string, interState: boolean): { checkpoints: Checkpoint[]; hours: number } {
  const places =
    fromCity.toLowerCase() === toCity.toLowerCase()
      ? [`Left ${fromCity} works`, `Reached ${toCity} site`]
      : [`Left ${fromCity} works`, "Highway toll plaza", ...(interState ? [`${toState} border check post`] : []), `Reached ${toCity}`];
  const checkpoints = places.map((place) => ({ place, at: null }));
  return { checkpoints, hours: transitHours(checkpoints) };
}

/** Typical driving time for a route: across town, within the state, or across a state border */
export const transitHours = (cps: Pick<Checkpoint, "place">[]) => (cps.length <= 2 ? 2 : cps.some((c) => c.place.endsWith("border check post")) ? 26 : 9);

/** Payment status of an invoice from its allocations (derived, never stored). */
export function invoiceState(total: Paise, paid: Paise, dueAt: Millis, now: Millis) {
  const outstanding = Math.max(0, total - paid);
  if (outstanding === 0) return { key: "paid" as const, label: "Paid", tone: "ok" as const, outstanding, daysOver: 0 };
  const daysOver = Math.floor((now - dueAt) / 86_400_000);
  if (daysOver > 0) return { key: "overdue" as const, label: `Overdue ${daysOver}d`, tone: "danger" as const, outstanding, daysOver };
  if (paid > 0) return { key: "part" as const, label: "Part paid", tone: "info" as const, outstanding, daysOver };
  return { key: "due" as const, label: "Due", tone: "neutral" as const, outstanding, daysOver };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const tallyDate = (t: Millis) => {
  const d = new Date(t);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
};
const amt = (p: Paise) => (p / 100).toFixed(2);

/**
 * Tally-style sales voucher XML for a set of invoices (simulated: the structure Tally's import expects, with demo
 * ledgers). Party debit = grand total; credit sales by GST rate and the tax ledgers; round-off balances it.
 */
export function tallyXml(rows: { invoice: Invoice; party: string; totals: QuoteTotals }[], company: string): string {
  const vouchers = rows.map(({ invoice: inv, party, totals: t }) => {
    const entries: string[] = [
      `      <ALLLEDGERENTRIES.LIST><LEDGERNAME>${esc(party)}</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><AMOUNT>-${amt(t.grand)}</AMOUNT></ALLLEDGERENTRIES.LIST>`,
      ...t.byRate.map(
        (r) => `      <ALLLEDGERENTRIES.LIST><LEDGERNAME>Sales ${t.interState ? "Inter-state" : "Local"} @ ${r.rate}%</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${amt(r.taxable)}</AMOUNT></ALLLEDGERENTRIES.LIST>`,
      ),
    ];
    if (t.igst) entries.push(`      <ALLLEDGERENTRIES.LIST><LEDGERNAME>Output IGST</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${amt(t.igst)}</AMOUNT></ALLLEDGERENTRIES.LIST>`);
    if (t.cgst) entries.push(`      <ALLLEDGERENTRIES.LIST><LEDGERNAME>Output CGST</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${amt(t.cgst)}</AMOUNT></ALLLEDGERENTRIES.LIST>`);
    if (t.sgst) entries.push(`      <ALLLEDGERENTRIES.LIST><LEDGERNAME>Output SGST</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${amt(t.sgst)}</AMOUNT></ALLLEDGERENTRIES.LIST>`);
    if (t.roundOff) entries.push(`      <ALLLEDGERENTRIES.LIST><LEDGERNAME>Round off</LEDGERNAME><ISDEEMEDPOSITIVE>${t.roundOff < 0 ? "Yes" : "No"}</ISDEEMEDPOSITIVE><AMOUNT>${amt(t.roundOff)}</AMOUNT></ALLLEDGERENTRIES.LIST>`);
    return [
      `   <TALLYMESSAGE xmlns:UDF="TallyUDF">`,
      `    <VOUCHER VCHTYPE="Sales" ACTION="Create">`,
      `     <DATE>${tallyDate(inv.issuedAt)}</DATE>`,
      `     <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>`,
      `     <VOUCHERNUMBER>${esc(inv.number)}</VOUCHERNUMBER>`,
      `     <PARTYLEDGERNAME>${esc(party)}</PARTYLEDGERNAME>`,
      `     <PLACEOFSUPPLY>${esc(inv.placeOfSupply)}</PLACEOFSUPPLY>`,
      `     <NARRATION>${esc(`${inWords(t.grand)}${inv.ewayBill ? `. E-way bill ${inv.ewayBill}` : ""}`)}</NARRATION>`,
      ...entries,
      `    </VOUCHER>`,
      `   </TALLYMESSAGE>`,
    ].join("\n");
  });
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<!-- ForgeLayer demo export (simulated). Ledger names are examples; map them to your Tally ledgers before importing. -->`,
    `<ENVELOPE>`,
    ` <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>`,
    ` <BODY>`,
    `  <IMPORTDATA>`,
    `   <REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${esc(company)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC>`,
    `   <REQUESTDATA>`,
    ...vouchers,
    `   </REQUESTDATA>`,
    `  </IMPORTDATA>`,
    ` </BODY>`,
    `</ENVELOPE>`,
  ].join("\n");
}

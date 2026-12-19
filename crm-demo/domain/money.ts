import type { Paise } from "./types";

/** ₹ amount → paise. Rounds to the nearest paisa so float input can never leak into stored money. */
export const rupees = (r: number): Paise => Math.round(r * 100);

/** Rounds paise to the nearest whole rupee (still in paise). */
export const roundRupee = (p: Paise): Paise => Math.round(p / 100) * 100;

const full = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plain = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

const trim = (n: number, digits: number) => {
  const s = n.toFixed(digits);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
};

/**
 * Indian formatting: ₹4,85,000. compact: ₹18.4 L / ₹1.25 Cr (lakh and crore, as Indian businesses read money).
 * exact: always two decimals (documents).
 */
export function inr(p: Paise, mode: "full" | "compact" | "exact" = "full"): string {
  if (mode === "exact") return exact.format(p / 100);
  const r = p / 100;
  if (mode === "compact") {
    const a = Math.abs(r);
    const sign = r < 0 ? "−" : "";
    if (a >= 1e7) return `${sign}₹${trim(a / 1e7, 2)} Cr`;
    if (a >= 1e5) return `${sign}₹${trim(a / 1e5, a >= 1e6 ? 1 : 2)} L`;
    if (a >= 1e3) return `${sign}₹${trim(a / 1e3, 1)}K`;
  }
  return full.format(Math.round(r));
}

/** Plain Indian-grouped number: 1,25,000 */
export const num = (n: number) => plain.format(n);

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
  "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function below100(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
}
function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? ONES[h] + " Hundred" : "", r ? below100(r) : ""].filter(Boolean).join(" ");
}

/** Whole rupees in words, Indian system: "Rupees Twenty Four Lakh Eighteen Thousand Only". */
export function inWords(p: Paise): string {
  let n = Math.round(Math.abs(p) / 100);
  if (n === 0) return "Rupees Zero Only";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1e3);
  n %= 1e3;
  if (crore) parts.push((crore >= 1000 ? inWords(crore * 100).replace(/^Rupees | Only$/g, "") : crore >= 100 ? below1000(crore) : below100(crore)) + " Crore");
  if (lakh) parts.push(below100(lakh) + " Lakh");
  if (thousand) parts.push(below100(thousand) + " Thousand");
  if (n) parts.push(below1000(n));
  return `Rupees ${parts.join(" ")} Only`;
}

export const pct = (n: number, digits = 1) => `${trim(n, digits)}%`;

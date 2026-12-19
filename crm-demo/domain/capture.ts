/**
 * Smart capture: turn a pasted WhatsApp message or email into enquiry fields.
 * Pure and deterministic. It fills only what it can find with confidence; the person checks and saves.
 */
import type { Blueprint } from "./blueprints";
import { num, rupees } from "./money";
import type { CrmData, Paise } from "./types";

export interface Captured {
  accountName: string;
  contactName: string;
  contactTitle: string;
  phone: string;
  email: string;
  city: string;
  requirement: string;
  title: string;
  estimate: Paise | null;
  source: string;
  kind: "company" | "person";
}
export type CapturedKey = Exclude<keyof Captured, "kind">;
export interface CaptureResult {
  fields: Partial<Captured>;
  filled: CapturedKey[];
}

const CITIES = [
  "Coimbatore", "Chennai", "Madurai", "Tiruppur", "Salem", "Erode", "Tiruchirappalli", "Trichy", "Hosur", "Karur", "Namakkal", "Vellore",
  "Tirunelveli", "Thoothukudi", "Dindigul", "Pollachi", "Kanchipuram", "Sriperumbudur", "Puducherry", "Bengaluru", "Bangalore", "Mysuru",
  "Hubballi", "Mangaluru", "Kochi", "Ernakulam", "Aluva", "Thrissur", "Palakkad", "Kozhikode", "Thiruvananthapuram", "Hyderabad", "Visakhapatnam",
];
const TITLE_WORDS = /\b((?:Purchase|Procurement|Plant|Maintenance|Operations|Project|Projects|Facility|Facilities|Admin|Stores?|General|Managing|Technical|Finance|Production|Quality|Logistics|Supply Chain)\s+(?:Manager|Head|Director|Engineer|Officer|Lead|Executive|Controller))\b/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE_INTL = /\+91[\s-]?[\d•xX*][\d•xX*\s-]{7,12}[\d•xX*]/;
const PHONE_LOCAL = /\b[6-9]\d{4}[\s-]?\d{5}\b/;
const NAME_INTRO = /(?:[Tt]his is|I am|I['’]m|[Mm]y name is)[ \t]+([A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){0,2})/;
const NAME_SIGN = /(?:Regards|Thanks|Thank you|Best|Sincerely),?[ \t]*\n+[ \t]*([A-Z][a-z]+(?:[ \t]+[A-Z][a-z.]+){0,2})/;
const COMPANY_AT = /\b(?:at|from)[ \t]+([A-Z][\w&.'’-]*(?:[ \t]+(?:[A-Z][\w&.'’-]*|&|and|of))*)/g;
const COMPANY_HINT = /\b(?:Pvt|Ltd|LLP|Limited|Industries|Mills|Hospital|Clinic|School|Traders|Enterprises|Exports|Foods|Pharma|Textiles|Infra|Logistics|Builders|Motors|Systems|Works|Hotel|Hotels|Group)\b/;
const QTY_LINE = /(\d[\d,]*)\s*(?:×|x|X|nos?\.?|units?|pcs|sets?)\s+([^,;\n]+)/g;
const NEED = /[^.\n]*\b(?:need|require|requirement|looking for|interested in|quotation for|quote for|enquir|want)\b[^.\n]*/i;
const MONEY_CUE = /(?:budget|around|approx\.?|approximately|about|up to|upto|within)[^₹\d\n]{0,25}(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|crores?|cr\b|k\b)?/i;
const MONEY_SIGN = /₹\s*(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|crores?|cr\b|k\b)?/i;
const ABBREV = /\b(?:Ltd|Pvt|Co|Inc)\.$/;

const unit = (u: string | undefined) => {
  const s = (u ?? "").toLowerCase();
  if (s.startsWith("l")) return 1e5;
  if (s.startsWith("c")) return 1e7;
  if (s === "k") return 1e3;
  return 1;
};

const wordIn = (text: string, word: string) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text);

export function parseEnquiry(text: string, bp: Blueprint, data: CrmData): CaptureResult {
  const t = text.replace(/\r/g, "").trim();
  const f: Partial<Captured> = {};
  if (!t) return { fields: f, filled: [] };

  const cities = [...new Set([...data.accounts.map((a) => a.city), bp.company.city, ...CITIES])];
  const isCity = (s: string) => cities.some((c) => c.toLowerCase() === s.toLowerCase().replace(/[.,]$/, ""));

  const email = t.match(EMAIL)?.[0];
  if (email) f.email = email;
  const phone = (t.match(PHONE_INTL) ?? t.match(PHONE_LOCAL))?.[0];
  if (phone) f.phone = phone.trim();

  const name = (t.match(NAME_INTRO) ?? t.match(NAME_SIGN))?.[1];
  if (name && !isCity(name)) f.contactName = name.trim();

  // company: "... at Nilavan Spinning Mills, Tiruppur" / "from Arora Foods"; never a city
  for (const m of t.matchAll(COMPANY_AT)) {
    let c = m[1].trim();
    if (!ABBREV.test(c)) c = c.replace(/[.]$/, "");
    const words = c.split(/\s+/);
    if (isCity(words[0]) || (name && c === name)) continue;
    if (words.length >= 2 || COMPANY_HINT.test(c)) {
      f.accountName = c;
      break;
    }
  }
  if (!f.accountName) {
    const line = t.split("\n").find((l) => COMPANY_HINT.test(l) && !EMAIL.test(l));
    const m = line?.match(/([A-Z][\w&.'’-]*(?:\s+[A-Z][\w&.'’-]*)*\s+(?:Pvt\.?\s*Ltd\.?|Ltd\.?|LLP|Limited|Industries|Mills|Hospital|Clinic|School|Traders|Enterprises|Exports|Foods|Pharma|Textiles))/);
    if (m) f.accountName = m[1].trim();
  }
  f.kind = f.accountName ? "company" : "person";
  if (!f.accountName && f.contactName) f.accountName = f.contactName;

  const title = [...bp.contactTitles].sort((a, b) => b.length - a.length).find((x) => wordIn(t, x)) ?? t.match(TITLE_WORDS)?.[1];
  if (title) f.contactTitle = title;

  const city = cities
    .map((c) => ({ c, i: t.search(new RegExp(`\\b${c}\\b`, "i")) }))
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i)[0]?.c;
  if (city) f.city = city;

  // requirement: "2 × Product" lines, else the sentence that states the need
  const lines: { qty: number; name: string }[] = [];
  for (const m of t.matchAll(QTY_LINE)) {
    const n = m[2].trim().replace(/[.]$/, "");
    if (n.length > 2 && !/^(weeks?|days?|months?|years?)\b/i.test(n)) lines.push({ qty: Number(m[1].replace(/,/g, "")), name: n });
  }
  if (lines.length) f.requirement = lines.map((l) => `${l.qty} × ${l.name}`).join("; ");
  else {
    const need = t.match(NEED)?.[0]?.trim();
    if (need) f.requirement = need.replace(/^(hi|hello|dear)[^,]*,\s*/i, "");
  }

  // title: the blueprint deal type whose items match best, else the first item
  if (lines.length) {
    const codes = new Set(
      lines.map((l) => data.products.find((p) => p.name.toLowerCase() === l.name.toLowerCase() || l.name.toLowerCase().includes(p.name.toLowerCase()))?.code).filter(Boolean) as string[],
    );
    const best = bp.deals
      .map((d) => ({ d, hits: d.items.filter((code) => codes.has(code.split(":")[0])).length }))
      .sort((a, b) => b.hits - a.hits)[0];
    f.title = best && best.hits > 0 ? best.d.title : `${lines[0].name}${lines.length > 1 ? ` + ${lines.length - 1} more` : ""}`;
  } else if (f.requirement) {
    f.title = f.requirement.split(/\s+/).slice(0, 7).join(" ").replace(/[,.;:]$/, "");
  }

  const money = t.match(MONEY_CUE) ?? t.match(MONEY_SIGN);
  if (money) {
    const value = Number(money[1].replace(/,/g, "")) * unit(money[2]);
    if (value > 0) f.estimate = rupees(value);
  }

  const source =
    bp.sources.find((s) => wordIn(t, s)) ??
    (/whats\s?app/i.test(t) ? bp.sources.find((s) => /whatsapp/i.test(s)) : undefined) ??
    (/website|contact form|web form/i.test(t) ? bp.sources.find((s) => /website/i.test(s)) : undefined);
  if (source) f.source = source;

  const filled = (Object.keys(f) as (keyof Captured)[]).filter((k): k is CapturedKey => k !== "kind");
  return { fields: f, filled };
}

const SAMPLE_PEOPLE = [
  ["Harini", "Venkatesh"],
  ["Naveen", "Raj"],
  ["Lakshmi", "Narayanan"],
];

const variantOf = (name: string) => {
  const stripped = name.replace(/\s*(?:Pvt\.?\s*Ltd\.?|Private Limited|Limited|Ltd\.?|LLP|& Co\.?)$/i, "").trim();
  if (stripped !== name) return stripped;
  const words = name.split(" ");
  const last = words[words.length - 1];
  if (last.length > 4 && last.endsWith("s")) return [...words.slice(0, -1), last.slice(0, -1)].join(" ");
  return name;
};
const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "").slice(0, 18);

/** A realistic message from an existing customer, spelled a little differently, so duplicate detection has something to catch. */
export function sampleMessage(bp: Blueprint, data: CrmData, variant = 0): string {
  const won = data.accounts.filter((a) => data.deals.some((d) => d.accountId === a.id && d.stage === "won"));
  const acc = won[variant % Math.max(1, won.length)] ?? data.accounts[0];
  const tpl = bp.deals[(2 + variant) % bp.deals.length];
  let total = 0;
  const lines = tpl.items
    .slice(0, 3)
    .map((code, i) => {
      const [c, q] = code.split(":");
      const p = data.products.find((x) => x.code === c);
      if (!p) return null;
      const qty = q ? Number(q) : i === 0 ? 2 : 1;
      total += p.price * qty;
      return `${num(qty)} × ${p.name}`;
    })
    .filter(Boolean)
    .join("\n");
  const r = (total * 1.1) / 100;
  const budget = r >= 1e5 ? `₹${Math.round(r / 1e4) / 10} lakh` : `₹${num(Math.round(r / 1000) * 1000)}`;
  const via = bp.sources.find((s) => /whatsapp/i.test(s)) ?? bp.sources[0];

  if (acc.kind === "person") {
    const [first, ...rest] = acc.name.split(" ");
    return [
      `Hello, I'm ${acc.name} from ${acc.city}.`,
      `I'd like the details and cost for:`,
      lines,
      `Please call me back this week. Budget is around ${budget}.`,
      `+91 97••• ••508 · ${slug(first)}.${slug(rest.join(" ") || "home")}@mail.example`,
      `(sent via ${via})`,
    ].join("\n");
  }
  const [first, last] = SAMPLE_PEOPLE[variant % SAMPLE_PEOPLE.length];
  const title = bp.contactTitles[0] ?? "Purchase Manager";
  return [
    `Hi, this is ${first} ${last}, ${title} at ${variantOf(acc.name)}, ${acc.city}.`,
    `We need a quotation for:`,
    lines,
    `Delivery within 6 weeks, budget is around ${budget}.`,
    `Call me on +91 98••• ••214 or mail ${first.toLowerCase()}@${slug(acc.name)}.example`,
    `(sent via ${via})`,
  ].join("\n");
}

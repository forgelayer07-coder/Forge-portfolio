import { site, waLink } from "./site";
import type { IconName } from "./icons";

export interface Channel {
  icon: IconName;
  title: string;
  detail: string;
  href: string;
  external?: boolean;
  primary?: boolean;
}

export const CHANNELS: readonly Channel[] = [
  { icon: "c_whatsapp", title: "WhatsApp", detail: `Fastest reply · ${site.phoneDisplay}`, href: waLink(), external: true, primary: true },
  { icon: "c_phone", title: "Call", detail: site.phoneDisplay, href: site.phoneHref },
  { icon: "c_mail", title: "Email", detail: site.email, href: `mailto:${site.email}` },
  { icon: "c_calendar", title: "Book a visit", detail: "30-minute slots, at your office or online", href: site.bookingUrl },
];

/** Enquiry form industry options: the 8 industries + SaaS + Other. */
export const ENQUIRY_INDUSTRIES: readonly string[] = [
  "Manufacturing",
  "Trading and distribution",
  "Services",
  "Retail",
  "Healthcare and clinics",
  "Education and schools",
  "Construction",
  "Logistics",
  "SaaS or startup product",
  "Other",
];

/** Validation rules shared by the form (client) and the Pages Function (server). Keep in sync. */
export const PHONE_RE = /^(?:\+?91|0)?[6-9]\d{9}$/;
export const ENQUIRY_LIMITS = { name: [2, 80], company: [2, 120], message: [10, 2000] } as const;

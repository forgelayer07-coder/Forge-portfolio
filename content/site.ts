/**
 * Site-wide facts. PLACEHOLDERS are marked: replace before launch (see README "Before launch").
 * Never put invented clients, numbers or results anywhere on the site.
 */
export const site = {
  name: "ForgeLayer",
  /** PLACEHOLDER: final domain. Used for canonical URLs, sitemap and Open Graph. */
  url: "https://forgelayer.example",
  tagline: "Your business, connected.",
  description:
    "ForgeLayer builds ERP, CRM, SaaS and custom software on one tested core, configured to how your business works, for any industry.",
  location: "Coimbatore, Tamil Nadu",
  locality: "Coimbatore",
  region: "Tamil Nadu",
  country: "IN",
  /** PLACEHOLDER: WhatsApp number in international format without + (e.g. 9198xxxxxxxx). */
  whatsapp: "910000000000",
  /** PLACEHOLDER */
  phoneDisplay: "+91 00000 00000",
  /** PLACEHOLDER */
  phoneHref: "tel:+910000000000",
  /** Contact email address. */
  email: "forgelayer07@gmail.com",
  /** PLACEHOLDER: booking link (Cal.com, Google Calendar appointment page...). Until then it points at the form. */
  bookingUrl: "/contact/",
  /**
   * Where the CRM demo app (crm-demo/ in this repo) is deployed: linked, never embedded.
   * Set NEXT_PUBLIC_DEMO_URL on the host (e.g. https://demo.forgelayer.in). Until then the demo buttons
   * say "Ask for an early look" instead of pointing at a dead address.
   */
  demoBaseUrl: (process.env.NEXT_PUBLIC_DEMO_URL || "https://demo.forgelayer.example").replace(/\/+$/, ""),
  /** True while contact details above are placeholders: hides phone/email from structured data. */
  contactIsPlaceholder: true,
  year: 2026,
} as const;

/** True once a real demo address is set (see demoBaseUrl). */
export const demoLive = !site.demoBaseUrl.includes(".example");

/** WhatsApp deep link with a pre-filled first line naming the page (plan: contact paths). */
export function waLink(page?: string): string {
  const text = page ? `Hi ForgeLayer, I saw your ${page} page` : "Hi ForgeLayer, I saw your website";
  return `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
}

export interface NavLink {
  href: string;
  label: string;
}

/** Desktop nav (Solutions, Industries, Demos, Approach + "Book a visit"). Hash links work from every page. */
export const NAV: readonly NavLink[] = [
  { href: "/#solutions", label: "Solutions" },
  { href: "/#industries", label: "Industries" },
  { href: "/#demos", label: "Demos" },
  { href: "/#approach", label: "Approach" },
];

/** Mobile sheet adds How we build and Contact. */
export const MOBILE_NAV: readonly NavLink[] = [
  { href: "/#solutions", label: "Solutions" },
  { href: "/#industries", label: "Industries" },
  { href: "/#platform", label: "How we build" },
  { href: "/#demos", label: "Demos" },
  { href: "/#approach", label: "Approach" },
  { href: "/#contact", label: "Contact" },
];

export const FOOTER_EXPLORE: readonly NavLink[] = [
  { href: "/#solutions", label: "Solutions" },
  { href: "/#industries", label: "Industries" },
  { href: "/#platform", label: "How we build" },
  { href: "/demos/", label: "Demos" },
  { href: "/#approach", label: "Approach" },
];

export const FOOTER_LEGAL: readonly NavLink[] = [
  { href: "/privacy/", label: "Privacy policy" },
  { href: "/privacy/#terms", label: "Terms of use" },
];

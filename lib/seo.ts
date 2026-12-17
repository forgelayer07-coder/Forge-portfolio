import type { Metadata } from "next";
import { site } from "@/content/site";
import type { Solution } from "@/content/solutions";

export const absoluteUrl = (path = "/") => new URL(path, site.url).toString();

/** Per-page metadata with canonical URL, Open Graph and Twitter card. Images come from opengraph-image files. */
export function pageMetadata({ title, description, path }: { title?: string; description: string; path: string }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: site.name,
      locale: "en_IN",
      url: path,
      title: title ? `${title} · ${site.name}` : `${site.name} · ${site.tagline}`,
      description,
    },
    twitter: { card: "summary_large_image" },
  };
}

const address = {
  "@type": "PostalAddress",
  addressLocality: site.locality,
  addressRegion: site.region,
  addressCountry: site.country,
};

/** LocalBusiness JSON-LD for the homepage (plan). Phone and email are left out while they are placeholders. */
export function localBusinessJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": absoluteUrl("/#business"),
    name: site.name,
    url: absoluteUrl("/"),
    description: site.description,
    slogan: site.tagline,
    address,
    areaServed: [{ "@type": "State", name: "Tamil Nadu" }, { "@type": "Country", name: "India" }],
    ...(site.contactIsPlaceholder ? {} : { telephone: site.phoneDisplay, email: site.email }),
  };
}

/** Service JSON-LD for each solution page (plan). */
export function serviceJsonLd(s: Solution) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: s.name,
    serviceType: s.page.title,
    description: s.page.metaDescription,
    url: absoluteUrl(`/solutions/${s.slug}/`),
    areaServed: { "@type": "Country", name: "India" },
    provider: { "@type": "LocalBusiness", "@id": absoluteUrl("/#business"), name: site.name, url: absoluteUrl("/"), address },
  };
}

export function breadcrumbJsonLd(items: ReadonlyArray<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absoluteUrl(it.path) })),
  };
}

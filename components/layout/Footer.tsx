import Link from "next/link";
import { Brand } from "@/components/Brand";
import { FOOTER_EXPLORE, FOOTER_LEGAL, site, waLink } from "@/content/site";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap foot-grid">
        <div className="foot-brand">
          <Brand href="/" />
          <p>Your business, connected. ERP, CRM, SaaS and custom software for growing businesses in Tamil Nadu and beyond.</p>
        </div>
        <div>
          <h4>Explore</h4>
          {FOOTER_EXPLORE.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </div>
        <div>
          <h4>Contact</h4>
          <a href={waLink()} target="_blank" rel="noopener">
            WhatsApp
          </a>
          <a href={`mailto:${site.email}`}>{site.email}</a>
          <span>{site.location}</span>
        </div>
        <div>
          <h4>Legal</h4>
          {FOOTER_LEGAL.map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
        </div>
      </div>
      <div className="wrap foot-base">
        <span>© {site.year} ForgeLayer · Independent software studio initiative</span>
        <span>All demos are concept demonstrations on fictional data.</span>
      </div>
      <div className="foot-word" aria-hidden="true">
        ForgeLayer
      </div>
    </footer>
  );
}

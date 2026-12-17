import type { ReactNode } from "react";
import { SplitHeading } from "@/components/SplitHeading";
import { SmartLink } from "@/components/SmartLink";

export type Crumb = { name: string; path: string };

/** Sub-page header: breadcrumb trail (last item = this page), label, split h1, lead and optional actions. */
export function PageHero({ crumbs, label, title, lead, icon, children }: { crumbs: readonly Crumb[]; label: string; title: string; lead?: string; icon?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-hero">
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <ol>
            {crumbs.map((c, i) => (
              <li key={c.path}>
                {i < crumbs.length - 1 ? <SmartLink href={c.path}>{c.name}</SmartLink> : <span aria-current="page">{c.name}</span>}
              </li>
            ))}
          </ol>
        </nav>
        {icon}
        <p className="label">{label}</p>
        <SplitHeading as="h1" className="h2 page-h1" text={title} />
        {lead && (
          <p className="lead" data-reveal="">
            {lead}
          </p>
        )}
        {children}
      </div>
    </header>
  );
}

import type { CSSProperties } from "react";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { JsonLd } from "@/components/JsonLd";
import { SmartLink } from "@/components/SmartLink";
import { PageHero } from "@/components/pages/PageHero";
import { ModuleDiagram } from "@/components/pages/ModuleDiagram";
import { SOLUTIONS, nextSolution, solutionBySlug } from "@/content/solutions";
import { MODULES } from "@/content/engine";
import { INDUSTRIES } from "@/content/industries";
import { DEMOS } from "@/content/demos";
import { waLink } from "@/content/site";
import { breadcrumbJsonLd, pageMetadata, serviceJsonLd } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => SOLUTIONS.map((s) => ({ slug: s.slug }));

export async function generateMetadata({ params }: Props) {
  const s = solutionBySlug((await params).slug);
  if (!s) return {};
  return pageMetadata({ title: s.page.title, description: s.page.metaDescription, path: `/solutions/${s.slug}/` });
}

/** One template for every solution: icon → problem → what we build → modules (or the `why` section) → industries → demo or "Tell us your process" → next. */
export default async function SolutionPage({ params }: Props) {
  const s = solutionBySlug((await params).slug);
  if (!s) notFound();
  const p = s.page;
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Solutions", path: "/#solutions" },
    { name: s.name, path: `/solutions/${s.slug}/` },
  ];
  const industries = p.industries.length ? INDUSTRIES.filter((i) => p.industries.includes(i.slug)) : [];
  const demos = DEMOS.filter((d) => p.demos.includes(d.slug));
  const next = nextSolution(s.slug);
  return (
    <main id="main" className="page">
      <PageHero
        crumbs={crumbs}
        label={s.name}
        title={p.heading ?? p.title}
        lead={p.intro}
        icon={
          <span className="page-icon" data-inview="">
            <Icon name={s.icon} draw />
          </span>
        }
      >
        <div className="cta-row" data-reveal="">
          <SmartLink className="btn btn-signal mag" href="/contact/">
            Tell us your process
          </SmartLink>
          <a className="btn btn-ghost" href={waLink(s.name)} target="_blank" rel="noopener">
            Message us on WhatsApp
          </a>
        </div>
      </PageHero>

      <section className="section page-sec" aria-labelledby="problem-h">
        <div className="wrap">
          <p className="label warn-label">The problem</p>
          <h2 id="problem-h" className="h2 page-h2" data-reveal="">
            What it usually looks like today
          </h2>
          <ol className="pp-list">
            {p.problems.map((t, i) => (
              <li key={t} data-reveal="" style={{ "--i": i } as CSSProperties}>
                <b>{String(i + 1).padStart(2, "0")}</b>
                <span>{t}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section page-sec" aria-labelledby="build-h">
        <div className="wrap">
          <p className="label">What we build</p>
          <h2 id="build-h" className="h2 page-h2" data-reveal="">
            {s.build}
          </h2>
          <div className={p.features.length === 8 ? "feat-grid feat-grid-4" : "feat-grid"}>
            {p.features.map((f, i) => (
              <article key={f.title} className="feat tilt spot" data-reveal="" style={{ "--i": i } as CSSProperties}>
                <span className="feat-n">{String(i + 1).padStart(2, "0")}</span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {p.why ? (
        <section className="section page-sec" aria-labelledby="why-h">
          <div className="wrap mod-split">
            <div>
              <p className="label">{p.why.label}</p>
              <h2 id="why-h" className="h2 page-h2" data-reveal="">
                {p.why.title}
              </h2>
              <p className="lead" data-reveal="">
                {p.why.text}
              </p>
            </div>
            <ul className="mod-list mod-list-plain">
              {p.why.points.map((w) => (
                <li key={w.title} data-reveal="">
                  <span>
                    <b>{w.title}</b>
                    {w.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : (
      <section className="section page-sec" aria-labelledby="modules-h">
        <div className="wrap mod-split">
          <div>
            <p className="label">Core modules it uses</p>
            <h2 id="modules-h" className="h2 page-h2" data-reveal="">
              Built on the same tested core
            </h2>
            <p className="lead" data-reveal="">
              Every ForgeLayer system shares one database. These are the modules this solution switches on; the others can join later without re-typing anything.
            </p>
            <ul className="mod-list">
              {MODULES.filter((m) => p.modules.includes(m.key)).map((m) => (
                <li key={m.key} data-reveal="">
                  <Icon name={m.icon} />
                  <span>
                    <b>{m.label}</b>
                    {m.covers}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <ModuleDiagram lit={p.modules} />
        </div>
      </section>
      )}

      <section className="section page-sec" aria-labelledby="fit-h">
        <div className="wrap fit-grid">
          <div>
            <p className="label">Industries it suits</p>
            <h2 id="fit-h" className="h2 page-h2" data-reveal="">
              {industries.length ? "Configured in your industry’s words" : "Any business with a process to connect"}
            </h2>
            <ul className="fit-chips" data-reveal="">
              {(industries.length ? industries : INDUSTRIES).map((i) => (
                <li key={i.slug}>
                  <a href="/#industries">{i.name}</a>
                </li>
              ))}
            </ul>
            <p className="fine">{p.searchLine}</p>
          </div>
          <div className="rel">
            <p className="label">{demos.length ? "See it working" : "Your process first"}</p>
            {demos.length ? (
              demos.map((d) => (
                <SmartLink key={d.slug} className="rel-card" href={`/work/${d.slug}/`}>
                  <span className="tag">Concept demo {d.letter}</span>
                  <b>{d.title}</b>
                  <span className="rel-go">Read the walkthrough →</span>
                </SmartLink>
              ))
            ) : (
              <SmartLink className="rel-card" href="/contact/">
                <span className="tag">No demo yet</span>
                <b>Tell us your process</b>
                <span className="rel-go">We’ll map it with you and show what it looks like connected →</span>
              </SmartLink>
            )}
          </div>
        </div>
      </section>

      <nav className="next-sol" aria-label="Next solution">
        <div className="wrap">
          <SmartLink href={`/solutions/${next.slug}/`}>
            <span className="label">Next solution</span>
            <span className="next-name">
              {next.name} <span aria-hidden="true">→</span>
            </span>
          </SmartLink>
        </div>
      </nav>

      <JsonLd data={serviceJsonLd(s)} />
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
    </main>
  );
}

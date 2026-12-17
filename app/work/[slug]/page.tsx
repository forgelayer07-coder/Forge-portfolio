import type { CSSProperties } from "react";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { SmartLink } from "@/components/SmartLink";
import { PageHero } from "@/components/pages/PageHero";
import { DEMOS, demoBySlug } from "@/content/demos";
import { solutionBySlug } from "@/content/solutions";
import { site } from "@/content/site";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => DEMOS.map((d) => ({ slug: d.slug }));

export async function generateMetadata({ params }: Props) {
  const d = demoBySlug((await params).slug);
  if (!d) return {};
  return pageMetadata({ title: `${d.title}: concept demo walkthrough`, description: d.problem, path: `/work/${d.slug}/` });
}

/** demo.* stays a placeholder until the demo apps are deployed; until then the button points to contact. */
const demoLive = !site.demoBaseUrl.includes(".example");

/** Case study per demo (plan): problem → what the user does → what it automates → what management sees → what it replaces. */
export default async function WorkPage({ params }: Props) {
  const d = demoBySlug((await params).slug);
  if (!d) notFound();
  const sol = solutionBySlug(d.solution);
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Demo lab", path: "/demos/" },
    { name: d.title, path: `/work/${d.slug}/` },
  ];
  const facts = [
    { k: "The system automates", v: d.automates },
    { k: "Management sees", v: d.sees.charAt(0).toUpperCase() + d.sees.slice(1) },
    { k: "Manual work it replaces", v: d.replaces },
  ];
  return (
    <main id="main" className="page">
      <PageHero crumbs={crumbs} label={`Concept demo ${d.letter}`} title={d.title} lead={d.problem}>
        <div className="demo-tags" data-reveal="">
          <span className="tag">Concept demo</span>
          <span className={`status${d.status.live ? " live" : ""}`}>
            <i />
            {d.status.label}
          </span>
        </div>
        <div className="cta-row" data-reveal="">
          {d.status.live && demoLive ? (
            <a className="btn btn-signal mag" href={d.url} target="_blank" rel="noopener">
              Open demo as guest
            </a>
          ) : (
            <a className="btn btn-signal mag" href="/#contact">
              Ask for an early look
            </a>
          )}
          {sol && (
            <SmartLink className="btn btn-ghost" href={`/solutions/${sol.slug}/`}>
              {sol.name}
            </SmartLink>
          )}
        </div>
      </PageHero>

      <section className="section page-sec" aria-labelledby="walk-h">
        <div className="wrap walk">
          <div>
            <p className="label">What the user does</p>
            <h2 id="walk-h" className="h2 page-h2" data-reveal="">
              The workflow, step by step
            </h2>
            <ol className="walk-steps">
              {d.steps.map((t, i) => (
                <li key={t} data-reveal="" style={{ "--i": i } as CSSProperties}>
                  <b>{d.flow[i] ?? `Step ${i + 1}`}</b>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          </div>
          <dl className="facts">
            {facts.map((f) => (
              <div key={f.k} data-reveal="">
                <dt>{f.k}</dt>
                <dd>{f.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="section page-sec">
        <div className="wrap">
          <p className="fine note-box">
            Fictional sample data. Built from scratch on our own time and machines. Labelled “Concept demo” until we have real, authorised customer examples; we describe the manual work it replaces and never quote a made-up saving.
          </p>
        </div>
      </section>

      <JsonLd data={breadcrumbJsonLd(crumbs)} />
    </main>
  );
}

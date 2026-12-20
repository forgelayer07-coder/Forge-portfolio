import type { CSSProperties } from "react";
import { SplitHeading } from "@/components/SplitHeading";
import { DEMOS, PIPELINE_PREVIEW, type Demo } from "@/content/demos";
import { demoLive } from "@/content/site";

function DemoTags({ d }: { d: Demo }) {
  return (
    <div className="demo-tags">
      <span className="tag">Concept demo</span>
      <span className={`status${d.status.live ? " live" : ""}`}>
        <i />
        {d.status.label}
      </span>
    </div>
  );
}

function Flow({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="flowline">
      {steps.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ol>
  );
}

export function Demos() {
  const [a, b, c] = DEMOS;
  let ki = 0;
  return (
    <section className="section demos" id="demos" aria-labelledby="demo-h">
      <div className="wrap">
        <div className="sec-head split-head">
          <div>
            <p className="label">Demo lab</p>
            <SplitHeading id="demo-h" className="h2" text="Click through working software, not slides." />
          </div>
          <p className="lead" data-reveal="">
            Concept demos on fictional sample data, with a one-tap guest login. All three share one sample database: a deal won in A becomes an order in B and a work order in C.
          </p>
        </div>

        <article className="demo-row demo-a" data-reveal="">
          <div className="demo-letter" data-parallax="0.12" aria-hidden="true">
            {a.letter}
          </div>
          <div className="demo-info">
            <DemoTags d={a} />
            <h3>{a.title}</h3>
            <Flow steps={a.flow} />
            <p className="sees">
              <b>Management sees</b> {a.sees}
            </p>
            <div className="cta-row">
              {demoLive ? (
                <a className="btn btn-signal mag" href={a.url} target="_blank" rel="noopener">
                  Open demo as guest
                </a>
              ) : (
                <a className="btn btn-signal mag" href="/#contact">
                  Ask for an early look
                </a>
              )}
              <a className="btn btn-ghost" href={`/work/${a.slug}/`}>
                Read the walkthrough
              </a>
            </div>
          </div>
          <div className="app" id="appMock" data-inview="" role="img" aria-label="Preview of the CRM concept demo: a sales pipeline board with leads in four stages.">
            <div className="app-bar">
              <i />
              <i />
              <i />
              <span>demo.forgelayer / sales</span>
            </div>
            <div className="app-body">
              <div className="kpis">
                {PIPELINE_PREVIEW.kpis.map((k) => (
                  <div key={k.label} className={"late" in k && k.late ? "k-late" : undefined}>
                    <span>{k.label}</span>
                    <b>
                      {"prefix" in k && <small>{k.prefix}</small>}
                      <span className="n" data-count={k.value} data-dec={k.decimals}>
                        {k.value.toFixed(k.decimals)}
                      </span>
                      {"suffix" in k && <small>{k.suffix}</small>}
                    </b>
                  </div>
                ))}
              </div>
              <div className="scroll" data-lenis-prevent="">
                <div className="kanban">
                  {PIPELINE_PREVIEW.columns.map((col) => (
                    <div className="col" key={col.title}>
                      <p className="col-h">
                        {col.title} <span>{col.cards.length}</span>
                      </p>
                      {col.cards.map((card) => (
                        <div
                          key={card.name}
                          className={`kc${"due" in card ? " due" : ""}${"won" in card ? " won" : ""}`}
                          style={{ "--ki": ki++ } as CSSProperties}
                        >
                          <b>{card.name}</b>
                          <span>{card.need}</span>
                          <em>{card.value}</em>
                          {"due" in card && <small>{card.due}</small>}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
              <p className="app-note">Fictional companies and sample data</p>
            </div>
          </div>
        </article>

        <div className="demo-pair">
          {[b, c].map((d, i) => (
            <article key={d.slug} className="demo-row demo-sm tilt spot" data-reveal="" style={{ "--i": i } as CSSProperties}>
              <div className="demo-letter" data-parallax="0.08" aria-hidden="true">
                {d.letter}
              </div>
              <div className="demo-info">
                <DemoTags d={d} />
                <h3>
                  {d.title}
                  {d.flagship && <span className="flag">Flagship</span>}
                </h3>
                <Flow steps={d.flow} />
                <p className="sees">
                  <b>Management sees</b> {d.sees}
                </p>
                <div className="demo-links">
                  <a className="text-link" href={`/work/${d.slug}/`}>
                    Read the walkthrough →
                  </a>
                  {d.status.live && demoLive ? (
                    <a className="text-link" href={d.url} target="_blank" rel="noopener">
                      Open demo as guest →
                    </a>
                  ) : (
                    <a className="text-link" href="/#contact">
                      Ask for an early look →
                    </a>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

import type { CSSProperties } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { SplitHeading } from "@/components/SplitHeading";
import { SOLUTIONS } from "@/content/solutions";

export function Solutions() {
  return (
    <section className="section solutions" id="solutions" aria-labelledby="sol-h">
      <div className="wrap">
        <div className="sec-head split-head">
          <div>
            <p className="label">Solutions</p>
            <SplitHeading id="sol-h" className="h2" text="Software shaped around how your business actually runs." />
          </div>
          <p className="lead" data-reveal="">
            Start with the one process that hurts most. Every module shares the same customers, items, orders and money, so the next one plugs in without starting over.
          </p>
        </div>
        <div className="sol-grid">
          {SOLUTIONS.map((s, i) => (
            <article key={s.slug} className="sol tilt spot" data-reveal="" style={{ "--i": i % 3 } as CSSProperties}>
              <div className="sol-top">
                <Icon name={s.icon} draw />
                <span className="sol-num">{String(i + 1).padStart(2, "0")}</span>
              </div>
              <h3>
                <Link href={`/solutions/${s.slug}/`} className="sol-link">
                  {s.name}
                </Link>
              </h3>
              <p>{s.short}</p>
              <dl>
                <div>
                  <dt>Problem</dt>
                  <dd className="prob">{s.problem}</dd>
                </div>
                <div>
                  <dt>What we build</dt>
                  <dd>{s.build}</dd>
                </div>
              </dl>
              <a className="text-link" href={s.cta.href}>
                {s.cta.label} →
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

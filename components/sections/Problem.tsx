import type { CSSProperties } from "react";
import { Icon } from "@/components/Icon";
import { SplitHeading } from "@/components/SplitHeading";
import { MESSY_TOOLS, PAINS } from "@/content/problems";

export function Problem() {
  return (
    <section className="section problem" id="problem" aria-labelledby="problem-h">
      <div className="wrap">
        <div className="sec-head">
          <p className="label warn-label">The problem</p>
          <SplitHeading id="problem-h" className="h2" text="Most businesses run on tools that never talk to each other." />
          <p className="lead" data-reveal="">
            Sales in diaries. Stock in Excel. Approvals on WhatsApp. Every team keeps its own version of the truth, and the owner stitches it together by phone.
          </p>
        </div>
        <div className="pain-grid">
          {PAINS.map((p, i) => (
            <article key={p.title} className="pain tilt spot" data-reveal="" style={{ "--i": i } as CSSProperties}>
              <Icon name={p.icon} />
              <h3>{p.title}</h3>
              <p>{p.text}</p>
              <p className="symptom">{p.symptom}</p>
            </article>
          ))}
        </div>
      </div>
      <div className="marquee" aria-hidden="true">
        <div className="marquee-in" id="marquee">
          {[...MESSY_TOOLS, ...MESSY_TOOLS].map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

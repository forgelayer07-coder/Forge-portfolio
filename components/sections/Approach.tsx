import { SplitHeading } from "@/components/SplitHeading";
import { STEPS } from "@/content/steps";

export function Approach() {
  return (
    <section className="section approach" id="approach" aria-labelledby="app-h">
      <div className="wrap app-grid">
        <div className="app-intro">
          <p className="label">Our approach</p>
          <SplitHeading id="app-h" className="h2" text="We start with your process, not a slide deck." />
          <p className="lead" data-reveal="">
            Eight steps from the first conversation to long-term support. You see working software every week, and nothing goes live until your people have tested it.
          </p>
        </div>
        <ol className="steps" id="steps">
          <li className="rail" aria-hidden="true">
            <i id="railFill" />
          </li>
          {STEPS.map((s, i) => (
            <li className="step" key={s.title}>
              <span className="step-n">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <p className="gets">
                <b>You get:</b> {s.gets}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

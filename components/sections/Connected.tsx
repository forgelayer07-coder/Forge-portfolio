import { SplitHeading } from "@/components/SplitHeading";
import { CORE, MODULES } from "@/content/engine";
import { ConnectedMotion } from "./motion/ConnectedMotion";

/** 3 · Connected. Six module cards around one database; pinned 200vh scrubbed timeline on Full. */
export function Connected() {
  return (
    <section className="connected" id="connected" aria-labelledby="conn-h">
      <a className="skip-anim" href="#solutions">
        Skip animation
      </a>
      <div className="conn-track">
        <div className="conn-stage">
          <div className="wrap conn-in">
            <div className="conn-copy">
              <p className="label">The connected business</p>
              <SplitHeading id="conn-h" className="h2" text="From scattered tools to one system." />
              <p className="conn-sub">
                Each team keeps working the way it knows. The data underneath becomes shared, so every update reaches everyone who needs it, the moment it happens.
              </p>
              <p className="conn-final" id="connFinal">
                One system. One source of truth.
              </p>
            </div>
            <div className="conn-map" id="connMap">
              <svg className="conn-lines" id="connLines" aria-hidden="true" />
              <div className="hub" id="hub">
                <svg viewBox="0 0 32 32" aria-hidden="true">
                  <path d="M16 3 27 9.5v13L16 29 5 22.5v-13z" fill="none" stroke="currentColor" strokeWidth="2" />
                  <circle cx="16" cy="16" r="3" fill="currentColor" />
                </svg>
                <b id="hubName">{CORE.label}</b>
                <span id="hubLine">{CORE.line}</span>
              </div>
              {MODULES.map((m) => (
                <article key={m.key} className="dept" data-k={m.key} data-why={m.why} tabIndex={0}>
                  <h3>{m.label}</h3>
                  <div className="st">
                    <p className="was">{m.was}</p>
                    <p className="now">{m.now}</p>
                  </div>
                  <p className="sr-only">{m.why}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
      <ConnectedMotion />
    </section>
  );
}

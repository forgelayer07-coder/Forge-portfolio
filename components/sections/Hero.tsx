import type { CSSProperties } from "react";
import { SplitHeading } from "@/components/SplitHeading";
import { HeroEngineSlot } from "@/components/scenes/HeroEngineSlot";
import { site, waLink } from "@/content/site";
import { HeroMotion } from "./motion/HeroMotion";

const ROWS = [
  { name: "SO-2041 · Bluebird Retail", state: "Dispatch", p: "70%" },
  { name: "INV-884 · Acme Castings", state: "Overdue", p: "40%", late: true },
  { name: "Lead · Cedar Clinics", state: "Quote sent", p: "55%" },
];

/** 1 · Hero. Headline is server HTML (LCP); the engine is WebGL on Full, a poster elsewhere. Pinned 180vh on Full. */
export function Hero() {
  return (
    <section className="hero" id="top" aria-labelledby="hero-h">
      <a className="skip-anim" href="#problem">
        Skip animation
      </a>
      <div className="hero-track">
        <div className="hero-stage">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <p className="label">Business software studio · {site.location}</p>
              <SplitHeading as="h1" variant="display" id="hero-h" className="display" text="Your business, connected." highlight={["connected."]} />
              <p className="lead">
                One connected software foundation for your sales, operations, inventory and business workflows. Configured around the way your business works.
              </p>
              <div className="cta-row">
                <a className="btn btn-signal mag" href="/#solutions">
                  Explore our solutions
                </a>
                <a className="btn btn-ghost mag" href="/#demos">
                  Explore the demos <span aria-hidden="true">→</span>
                </a>
              </div>
              <p className="hero-wa">
                Prefer to talk?{" "}
                <a href={waLink()} target="_blank" rel="noopener">
                  Message us on WhatsApp
                </a>
              </p>
            </div>
            <div className="hero-visual" aria-hidden="true">
              <HeroEngineSlot />
              <div className="board" id="board">
                <div className="board-h">
                  <span className="dot" /> Business board <span className="tag">Concept demo</span>
                </div>
                <div className="hud-row">
                  <span>Engine</span>
                  <b id="hudState">Connected</b>
                </div>
                <div className="hud-bar">
                  <i id="hudBar" />
                </div>
                <ul>
                  {ROWS.map((r) => (
                    <li key={r.name}>
                      <span>{r.name}</span>
                      <em className={r.late ? "late" : undefined}>{r.state}</em>
                      <i className={r.late ? "late" : undefined} style={{ "--p": r.p } as CSSProperties} />
                    </li>
                  ))}
                </ul>
                <p className="board-f">Fictional sample data</p>
              </div>
            </div>
          </div>
          <p className="scroll-hint" id="scrollHint" aria-hidden="true">
            <span />
            Scroll to take it apart
          </p>
        </div>
      </div>
      <HeroMotion />
    </section>
  );
}

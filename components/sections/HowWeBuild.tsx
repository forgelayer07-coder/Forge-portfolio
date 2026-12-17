import { SplitHeading } from "@/components/SplitHeading";
import { PlateStackSlot } from "@/components/scenes/PlateStackSlot";
import { LAYERS, PLATFORM_FINAL } from "@/content/platform";
import { BuildMotion } from "./motion/BuildMotion";

/** 6 · How we build: three layers; the plate stack lands one plate per step and locks into the logo (pinned 200vh on Full). */
export function HowWeBuild() {
  return (
    <section className="platform" id="platform" aria-labelledby="plat-h">
      <a className="skip-anim" href="#demos">
        Skip animation
      </a>
      <div className="plat-track">
        <div className="plat-stage">
          <div className="wrap plat-in">
            <div className="plat-copy">
              <p className="label">How we build</p>
              <SplitHeading id="plat-h" className="h2" text="Built around your business. Not the other way around." />
              <ol className="lays" id="lays">
                {LAYERS.map((l, i) => (
                  <li className="lay" key={l.title}>
                    <span className="lay-n">{i + 1}</span>
                    <div>
                      <h3>{l.title}</h3>
                      <p>{l.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="plat-final" id="platFinal">
                {PLATFORM_FINAL}
              </p>
            </div>
            <PlateStackSlot />
          </div>
        </div>
      </div>
      <BuildMotion />
    </section>
  );
}

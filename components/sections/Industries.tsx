import { Icon } from "@/components/Icon";
import { SplitHeading } from "@/components/SplitHeading";
import { IndustryEngineSlot } from "@/components/scenes/IndustryEngineSlot";
import { MODULES } from "@/content/engine";
import { INDUSTRIES } from "@/content/industries";
import { IndustriesMotion } from "./motion/IndustriesMotion";

/** 5 · Industries configurator: pick an industry and the same six core modules reshape into its words. */
export function Industries() {
  const first = INDUSTRIES[0];
  return (
    <section className="section industries" id="industries" aria-labelledby="ind-h">
      <div className="wrap">
        <div className="sec-head split-head">
          <div>
            <p className="label">Industries</p>
            <SplitHeading id="ind-h" className="h2" text="One core. Configured for your industry." />
          </div>
          <p className="lead" data-reveal="">
            Almost every business sells, buys, stocks, delivers, bills and reports. What changes is the workflow on top. Pick an industry and watch the same core reshape itself.
          </p>
        </div>

        <div className="ind-grid">
          <div className="ind-tabs" role="tablist" aria-label="Industries" id="indTabs">
            {INDUSTRIES.map((d, i) => (
              <button key={d.slug} className="ind-tab" type="button" role="tab" id={`tab-${i}`} aria-controls="indPanel" aria-selected={i === 0} tabIndex={i === 0 ? 0 : -1}>
                <i />
                {d.name}
              </button>
            ))}
          </div>

          <div className="ind-panel" id="indPanel" role="tabpanel" aria-labelledby="tab-0" aria-live="polite">
            <div className="ind-top">
              <div>
                <p className="ind-kicker">Configured for</p>
                <h3 id="indName">{first.name}</h3>
                <p className="ind-line" id="indLine">
                  {first.line}
                </p>
                <span className={`core-badge${first.engine ? "" : " req"}`} id="indBadge">
                  <i />
                  <span>{first.engine ? "Worked example" : "Configured on request"}</span>
                </span>
              </div>
              <IndustryEngineSlot />
            </div>
            <div className="mods" id="mods">
              {MODULES.map((m, k) => (
                <div className="mod lit" data-m={m.key} key={m.key}>
                  <span className="mod-core">
                    <Icon name={m.icon} />
                    {m.label}
                  </span>
                  <b className="mod-name">{first.modules[k]}</b>
                </div>
              ))}
            </div>
            <div className="ind-flow">
              <p className="ind-kicker">Typical workflow</p>
              <ol className="iflow" id="iflow">
                {first.flow.map((f, k) => (
                  <li key={f}>
                    <b>{k + 1}</b>
                    {f}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
        <p className="fine">
          Examples of how the core is configured for each industry. Not a list of past clients. Industries marked “Configured on request” have no worked example yet.
        </p>
      </div>
      <IndustriesMotion />
    </section>
  );
}

import type { CSSProperties } from "react";
import { Icon } from "@/components/Icon";
import { SplitHeading } from "@/components/SplitHeading";
import { TEAM } from "@/content/team";

export function Team() {
  return (
    <section className="section team" id="team" aria-labelledby="team-h">
      <div className="wrap">
        <div className="sec-head split-head">
          <div>
            <p className="label">Team</p>
            <SplitHeading id="team-h" className="h2" text="Three engineers who build the software businesses run on." />
          </div>
          <p className="lead" data-reveal="">
            ForgeLayer is an independent software studio initiative from Coimbatore. We show concept demos until we have real, permitted case studies to share.
          </p>
        </div>
        <div className="team-grid">
          {TEAM.map((m, i) => (
            <article key={m.role} className="member tilt spot" data-reveal="" style={{ "--i": i } as CSSProperties}>
              <div className="photo">
                {m.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- static export, no image optimisation
                  <img src={m.photo} alt="" width={640} height={400} loading="lazy" />
                ) : (
                  <>
                    <Icon name="person" />
                    <span>Photo to be added</span>
                  </>
                )}
              </div>
              <div className="m-body">
                <p className="m-role">{m.role}</p>
                {m.name ? <h3>{m.name}</h3> : <h3 className="tbd">Name to be added</h3>}
                <p>{m.bio}</p>
                <ul className="chips">
                  {m.chips.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
                {m.linkedin ? (
                  <a className="text-link" href={m.linkedin} target="_blank" rel="noopener">
                    LinkedIn profile →
                  </a>
                ) : (
                  <p className="m-pending">LinkedIn profile to be added</p>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

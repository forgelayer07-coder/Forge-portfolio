"use client";

import { useEffect, useRef } from "react";
import { useTier } from "@/lib/useTier";
import { onIndustryChange, sceneState } from "@/lib/scroll-state";
import { CORE_TEETH, MODULE_TEETH, gearPath, pitchRadius, ringGear, slotAngleSvg, type RingGear } from "@/lib/gear";
import { CORE, MODULES } from "@/content/engine";
import { DEFAULT_ENGINE_LABELS, INDUSTRIES, type IndustryEngine } from "@/content/industries";

const IM = 3.6;
const IVB = 150;
const CORE_R = pitchRadius(CORE_TEETH, IM);
const NS = "http://www.w3.org/2000/svg";
const BACK = "cubic-bezier(.2,.9,.25,1.15)";
const deg = (r: number) => ((r * 180) / Math.PI).toFixed(2);
const pct = (v: number) => `${(((v + IVB) / (IVB * 2)) * 100).toFixed(2)}%`;
const engineOf = (i: number) => INDUSTRIES[i]?.engine;
const teethFor = (slot: number, e?: IndustryEngine) => (slot === 3 ? (e?.opsTeeth ?? MODULE_TEETH) : MODULE_TEETH);
const layout = (e?: IndustryEngine) => MODULES.map((_, i) => ringGear(i, slotAngleSvg(i), teethFor(i, e), IM));
const labelsFor = (e?: IndustryEngine): readonly string[] => e?.labels ?? DEFAULT_ENGINE_LABELS;
const pointsOf = (gears: RingGear[], e?: IndustryEngine) => (e ? e.workflow.map((i) => `${gears[i].x.toFixed(1)} ${gears[i].y.toFixed(1)}`).join(" ") : "");

const INIT = engineOf(0);
const INIT_GEARS = layout(INIT);

/**
 * Industries engine (same gear rules as the hero, drawn flat in SVG): picking Manufacturing, Trading or Services
 * relabels the gears with a two-step flip (never mirrored text), swaps the Operations gear 12T ↔ 18T (re-placed
 * so it still meshes) and redraws the lime workflow line through that industry's modules. Other industries keep
 * the default words, dimmed. Gears turn while on screen (not on Calm).
 */
export function IndustryEngineSlot() {
  const tier = useTier();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = box.current;
    if (tier === null || !root) return;
    const coreRot = root.querySelector<SVGGElement>(".ig.core .rot")!;
    const outer = Array.from(root.querySelectorAll<SVGGElement>(".ig:not(.core)"));
    const rots = outer.map((o) => o.querySelector<SVGGElement>(".rot")!);
    const paths = outer.map((o) => o.querySelector<SVGPathElement>("path")!);
    const tags = Array.from(root.querySelectorAll<HTMLElement>(".itag:not(.core)"));
    const wf = root.querySelector<SVGPolylineElement>(".iwf")!;
    const dots = root.querySelector<SVGGElement>(".iwf-dots")!;
    const canAnimate = tier !== "calm" && typeof Element.prototype.animate === "function";
    const gears = INIT_GEARS.slice();
    let eng = INIT;
    let drive = 0;
    let token = 0;
    const timers = new Set<number>();
    const anims = new Set<Animation>();
    const track = (a: Animation) => {
      anims.add(a);
      a.finished.then(() => anims.delete(a), () => anims.delete(a));
      return a;
    };

    const drawRot = () => {
      coreRot.setAttribute("transform", `rotate(${deg(drive)})`);
      gears.forEach((g, i) => rots[i].setAttribute("transform", `rotate(${deg(g.phi0 + g.ratio * drive)})`));
    };
    const drawFlow = (e: IndustryEngine | undefined, animate: boolean) => {
      if (!e) {
        wf.style.opacity = "0";
        dots.replaceChildren();
        return;
      }
      wf.setAttribute("points", pointsOf(gears, e));
      dots.replaceChildren(
        ...e.workflow.map((i) => {
          const c = document.createElementNS(NS, "circle");
          c.setAttribute("class", "iwf-dot");
          c.setAttribute("r", "4");
          c.setAttribute("cx", gears[i].x.toFixed(1));
          c.setAttribute("cy", gears[i].y.toFixed(1));
          return c;
        }),
      );
      wf.style.opacity = "1";
      wf.style.strokeDashoffset = "0";
      if (animate) track(wf.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, delay: 250, easing: "cubic-bezier(.65,0,.35,1)", fill: "backwards" }));
    };
    const placeOps = (n: number, e: IndustryEngine | undefined, animate: boolean) => {
      gears[3] = ringGear(3, slotAngleSvg(3), n, IM);
      const g = gears[3];
      paths[3].setAttribute("d", gearPath(n, g.r, IM));
      outer[3].setAttribute("transform", `translate(${g.x.toFixed(2)} ${g.y.toFixed(2)})`);
      tags[3].style.left = pct(g.x);
      tags[3].style.top = pct(g.y);
      outer[3].style.opacity = "1";
      drawRot();
      drawFlow(e, animate);
    };

    const apply = (e: IndustryEngine | undefined, animate: boolean, force = false) => {
      const my = ++token;
      anims.forEach((a) => a.cancel());
      timers.forEach(clearTimeout);
      timers.clear();
      eng = e;
      const labels = labelsFor(e);
      tags.forEach((t, i) => {
        t.classList.toggle("dim", !e);
        if (t.textContent === labels[i]) return;
        if (!animate) {
          t.textContent = labels[i];
          return;
        }
        track(t.animate([{ transform: "translate(-50%,-50%) rotateX(0deg)" }, { transform: "translate(-50%,-50%) rotateX(90deg)" }], { duration: 160, delay: i * 50, fill: "forwards" })).finished.then(() => {
          if (my !== token) return;
          t.textContent = labelsFor(eng)[i];
          track(t.animate([{ transform: "translate(-50%,-50%) rotateX(-90deg)" }, { transform: "translate(-50%,-50%) rotateX(0deg)" }], { duration: 360, easing: BACK, fill: "forwards" }));
        }, () => {});
      });
      const n = teethFor(3, e);
      if (force || n !== gears[3].teeth) {
        if (animate) {
          outer[3].style.opacity = "0";
          const id = window.setTimeout(() => {
            timers.delete(id);
            if (my === token) placeOps(n, e, true);
          }, 200);
          timers.add(id);
          drawFlow(e, animate);
        } else placeOps(n, e, false);
      } else drawFlow(e, animate);
    };

    // Sync with the current selection (the DOM was rendered for industry 0), then follow changes.
    apply(engineOf(sceneState.industry.index), false, true);
    const off = onIndustryChange((i, animate) => apply(engineOf(i), animate && canAnimate));

    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      drive += dt * 0.45;
      drawRot();
    };
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && canAnimate && !raf) {
        last = 0;
        raf = requestAnimationFrame(loop);
      } else if (!e.isIntersecting && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    io.observe(root);

    return () => {
      off();
      io.disconnect();
      cancelAnimationFrame(raf);
      token++;
      anims.forEach((a) => a.cancel());
      timers.forEach(clearTimeout);
    };
  }, [tier]);

  const labels = labelsFor(INIT);
  return (
    <div className="ieng" ref={box} aria-hidden="true">
      <svg viewBox={`${-IVB} ${-IVB} ${IVB * 2} ${IVB * 2}`}>
        <g className="ig core">
          <g className="rot">
            <path d={gearPath(CORE_TEETH, CORE_R, IM)} />
          </g>
        </g>
        {INIT_GEARS.map((g) => (
          <g key={g.i} className="ig" transform={`translate(${g.x.toFixed(2)} ${g.y.toFixed(2)})`}>
            <g className="rot" transform={`rotate(${deg(g.phi0)})`}>
              <path d={gearPath(g.teeth, g.r, IM)} />
            </g>
          </g>
        ))}
        <polyline className="iwf" pathLength={1} strokeDasharray="1 1" points={pointsOf(INIT_GEARS, INIT)} style={{ strokeDashoffset: 0, opacity: INIT ? 1 : 0 }} />
        <g className="iwf-dots">
          {INIT?.workflow.map((i) => <circle key={i} className="iwf-dot" r={4} cx={INIT_GEARS[i].x.toFixed(1)} cy={INIT_GEARS[i].y.toFixed(1)} />)}
        </g>
      </svg>
      <span className="itag core" style={{ left: "50%", top: "50%" }}>
        {CORE.industryTag}
      </span>
      {INIT_GEARS.map((g, i) => (
        <span key={g.i} className={`itag${INIT ? "" : " dim"}`} style={{ left: pct(g.x), top: pct(g.y) }}>
          {labels[i]}
        </span>
      ))}
    </div>
  );
}

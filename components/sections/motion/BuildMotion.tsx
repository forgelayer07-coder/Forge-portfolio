"use client";

import { useEffect } from "react";
import { withGsap } from "@/lib/lazyGsap";
import { useTier } from "@/lib/useTier";
import { sceneState } from "@/lib/scroll-state";
import { damp, DAMP, plateFinalLine, plateLanded, tween } from "@/lib/motion";

/**
 * How we build progress (the plate stack reads sceneState.build.progress). Full: scroll through the 200vh pin,
 * damped. Lite: plays 0 → 1 once on entry (2.2 s). Calm: 1. Each layer lights as its plate lands.
 */
export function BuildMotion() {
  const tier = useTier();

  useEffect(() => {
    if (tier === null) return;
    const section = document.getElementById("platform");
    const track = section?.querySelector<HTMLElement>(".plat-track");
    const stage = section?.querySelector<HTMLElement>(".plat-stage");
    if (!section || !track || !stage) return;
    const lays = Array.from(section.querySelectorAll<HTMLElement>(".lay"));
    const draw = (p: number) => {
      sceneState.build.progress = p;
      lays.forEach((l, i) => l.classList.toggle("on", plateLanded(p, i) > 0.6));
      section.style.setProperty("--pfin", plateFinalLine(p).toFixed(3));
    };

    if (tier === "calm") {
      draw(1);
      return;
    }
    if (tier === "lite") {
      draw(0);
      let cancel = () => {};
      const io = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          io.disconnect();
          cancel = tween(2200, draw);
        },
        { threshold: 0.35 },
      );
      io.observe(stage);
      return () => {
        io.disconnect();
        cancel();
      };
    }

    draw(0);
    return withGsap(({ gsap, ScrollTrigger }) => {
      let raw = 0;
      const st = ScrollTrigger.create({ trigger: track, start: "top top", end: "bottom bottom", onUpdate: (s) => (raw = s.progress), onRefresh: (s) => (raw = s.progress) });
      let p = (raw = st.progress);
      draw(p);
      const tick = (_t: number, deltaMs: number) => {
        const next = damp(p, raw, DAMP.pinned, Math.min(0.05, deltaMs / 1000));
        if (Math.abs(next - p) > 0.0003) draw((p = next));
      };
      gsap.ticker.add(tick);
      return () => {
        gsap.ticker.remove(tick);
        st.kill();
      };
    });
  }, [tier]);

  return null;
}
